from datetime import date, timedelta
from fastapi import APIRouter, Depends

from app.auth import get_current_user_id
from app.db import db_get
from app.routers.tasks import _format_tasks, _get_actor_name, today_ist
from app.routers.teams import require_membership

router = APIRouter(tags=["dashboard", "progress"])


@router.get("/me/dashboard")
def get_my_dashboard(user_id: str = Depends(get_current_user_id)):
    """Return home dashboard counts, due-soon tasks, upcoming deadlines, and recent tasks."""
    user_name = _get_actor_name(user_id)

    memberships = db_get(
        "team_members",
        params={"user_id": f"eq.{user_id}", "select": "team_id"},
    )
    teams_count = len(memberships)

    raw_tasks = db_get(
        "tasks",
        params={
            "assignee_id": f"eq.{user_id}",
            "select": "*,team:teams(id,name)",
            "order": "updated_at.desc",
        },
    )
    tasks = _format_tasks(raw_tasks)

    today = today_ist()
    tomorrow = today + timedelta(days=1)

    pending_count = sum(1 for t in tasks if t["status"] != "completed")
    completed_count = sum(1 for t in tasks if t["status"] == "completed")
    overdue_count = sum(1 for t in tasks if t["is_overdue"])

    due_soon_tasks = []
    upcoming_deadlines = []

    for t in tasks:
        if t["status"] == "completed" or not t["due_date"]:
            continue
        try:
            due = date.fromisoformat(t["due_date"])
        except ValueError:
            continue
        if due in (today, tomorrow):
            due_soon_tasks.append(t)
        if due >= today:
            upcoming_deadlines.append(t)

    upcoming_deadlines.sort(key=lambda t: t["due_date"] or "9999-12-31")
    due_soon_tasks.sort(key=lambda t: t["due_date"] or "9999-12-31")

    return {
        "user_name": user_name,
        "counts": {
            "teams": teams_count,
            "pending": pending_count,
            "completed": completed_count,
            "overdue": overdue_count,
        },
        "due_soon_tasks": due_soon_tasks,
        "upcoming_deadlines": upcoming_deadlines[:5],
        "recent_tasks": tasks[:5],
    }


@router.get("/teams/{team_id}/progress")
def get_team_progress(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Return team completion totals and per-member task breakdown (members only)."""
    require_membership(team_id, user_id)

    member_rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "select": "user_id,role,profile:profiles(id,name)",
            "order": "joined_at.asc",
        },
    )

    raw_tasks = db_get(
        "tasks",
        params={
            "team_id": f"eq.{team_id}",
            "select": "*,team:teams(id,name)",
        },
    )
    tasks = _format_tasks(raw_tasks)

    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t["status"] == "completed")
    in_progress_tasks = sum(1 for t in tasks if t["status"] == "in_progress")
    pending_tasks = sum(1 for t in tasks if t["status"] == "pending")
    overdue_tasks = sum(1 for t in tasks if t["is_overdue"])
    completion_percent = (
        round((completed_tasks / total_tasks) * 100) if total_tasks > 0 else 0
    )

    members_progress = []
    for row in member_rows:
        uid = row["user_id"]
        profile = row.get("profile") or {}
        member_tasks = [t for t in tasks if t["assignee_id"] == uid]
        m_total = len(member_tasks)
        m_completed = sum(1 for t in member_tasks if t["status"] == "completed")
        m_pending = sum(1 for t in member_tasks if t["status"] != "completed")
        m_percent = round((m_completed / m_total) * 100) if m_total > 0 else 0

        members_progress.append(
            {
                "user_id": uid,
                "name": profile.get("name", "Student"),
                "role": row["role"],
                "total_tasks": m_total,
                "completed_tasks": m_completed,
                "pending_tasks": m_pending,
                "completion_percent": m_percent,
            }
        )

    return {
        "team_id": team_id,
        "total_tasks": total_tasks,
        "completed_tasks": completed_tasks,
        "in_progress_tasks": in_progress_tasks,
        "pending_tasks": pending_tasks,
        "overdue_tasks": overdue_tasks,
        "completion_percent": completion_percent,
        "members": members_progress,
    }

