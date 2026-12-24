from datetime import date, datetime, timedelta, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.db import db_delete, db_get, db_patch, db_post
from app.routers.teams import require_leader, require_membership

router = APIRouter(tags=["tasks"])

IST = timezone(timedelta(hours=5, minutes=30))

TaskPriority = Literal["low", "medium", "high"]
TaskStatus = Literal["pending", "in_progress", "completed"]


def today_ist() -> date:
    return datetime.now(IST).date()


def compute_is_overdue(due_date_str: str | None, task_status: str) -> bool:
    if not due_date_str or task_status == "completed":
        return False
    try:
        due = date.fromisoformat(due_date_str)
    except ValueError:
        return False
    return due < today_ist()


def _get_actor_name(user_id: str) -> str:
    rows = db_get(
        "profiles",
        params={"id": f"eq.{user_id}", "select": "name"},
    )
    return rows[0]["name"] if rows else "Someone"


def _log_activity(
    team_id: str,
    actor_id: str,
    action: str,
    summary: str,
    task_id: str | None = None,
) -> None:
    db_post(
        "activity_logs",
        {
            "team_id": team_id,
            "actor_id": actor_id,
            "task_id": task_id,
            "action": action,
            "summary": summary,
        },
    )


def _get_profiles_map(user_ids: list[str]) -> dict[str, str]:
    unique_ids = list({uid for uid in user_ids if uid})
    if not unique_ids:
        return {}
    id_list = ",".join(unique_ids)
    rows = db_get(
        "profiles",
        params={"id": f"in.({id_list})", "select": "id,name"},
    )
    return {row["id"]: row["name"] for row in rows}


def _format_task(row: dict, profiles_by_id: dict[str, str] | None = None) -> dict:
    team = row.get("team") or {}
    due = row.get("due_date")
    task_status = row["status"]
    assignee_id = row.get("assignee_id")
    assignee_name = (
        profiles_by_id.get(assignee_id)
        if assignee_id and profiles_by_id is not None
        else None
    )
    return {
        "id": row["id"],
        "team_id": row["team_id"],
        "team_name": team.get("name"),
        "title": row["title"],
        "description": row.get("description", ""),
        "assignee_id": assignee_id,
        "assignee_name": assignee_name,
        "priority": row["priority"],
        "status": task_status,
        "due_date": due,
        "is_overdue": compute_is_overdue(due, task_status),
        "created_by": row["created_by"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _format_tasks(rows: list[dict]) -> list[dict]:
    assignee_ids = [r["assignee_id"] for r in rows if r.get("assignee_id")]
    profiles_by_id = _get_profiles_map(assignee_ids)
    return [_format_task(r, profiles_by_id) for r in rows]


def _get_task_or_404(task_id: str) -> dict:
    rows = db_get(
        "tasks",
        params={
            "id": f"eq.{task_id}",
            "select": "*,team:teams(id,name)",
        },
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found",
        )
    return rows[0]


def _validate_assignee_in_team(team_id: str, assignee_id: str | None) -> None:
    if not assignee_id:
        return
    rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{assignee_id}",
            "select": "user_id",
        },
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Assignee must be a member of this team",
        )


def _status_summary(actor_name: str, title: str, new_status: str) -> str:
    if new_status == "completed":
        return f"{actor_name} completed {title}"
    if new_status == "in_progress":
        return f"{actor_name} started {title}"
    return f"{actor_name} moved {title} to Pending"


class TaskCreateIn(BaseModel):
    title: str
    description: str = ""
    assignee_id: str | None = None
    priority: TaskPriority = "medium"
    due_date: date | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 120):
            raise ValueError("Task title must be between 1 and 120 characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        return v.strip()


class TaskUpdateIn(BaseModel):
    title: str | None = None
    description: str | None = None
    assignee_id: str | None = None
    clear_assignee: bool = False
    priority: TaskPriority | None = None
    due_date: date | None = None
    clear_due_date: bool = False
    status: TaskStatus | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 120):
            raise ValueError("Task title must be between 1 and 120 characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None


class TaskStatusIn(BaseModel):
    status: TaskStatus


@router.get("/me/tasks")
def list_my_tasks(
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    priority: TaskPriority | None = Query(default=None),
    team_id: str | None = Query(default=None),
    overdue: bool | None = Query(default=None),
    user_id: str = Depends(get_current_user_id),
):
    """List tasks assigned to the signed-in user across all teams, with filters."""
    params: dict[str, str] = {
        "assignee_id": f"eq.{user_id}",
        "select": "*,team:teams(id,name)",
        "order": "due_date.asc.nullslast,created_at.desc",
    }
    if status_filter:
        params["status"] = f"eq.{status_filter}"
    if priority:
        params["priority"] = f"eq.{priority}"
    if team_id:
        params["team_id"] = f"eq.{team_id}"

    rows = db_get("tasks", params=params)
    tasks = _format_tasks(rows)
    if overdue is not None:
        tasks = [t for t in tasks if t["is_overdue"] is overdue]
    return tasks


@router.get("/teams/{team_id}/tasks")
def list_team_tasks(
    team_id: str,
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    priority: TaskPriority | None = Query(default=None),
    assignee_id: str | None = Query(default=None),
    overdue: bool | None = Query(default=None),
    user_id: str = Depends(get_current_user_id),
):
    """List and filter tasks in a team (team members only)."""
    require_membership(team_id, user_id)

    params: dict[str, str] = {
        "team_id": f"eq.{team_id}",
        "select": "*,team:teams(id,name)",
        "order": "due_date.asc.nullslast,created_at.desc",
    }
    if status_filter:
        params["status"] = f"eq.{status_filter}"
    if priority:
        params["priority"] = f"eq.{priority}"
    if assignee_id == "unassigned":
        params["assignee_id"] = "is.null"
    elif assignee_id:
        params["assignee_id"] = f"eq.{assignee_id}"

    rows = db_get("tasks", params=params)
    tasks = _format_tasks(rows)
    if overdue is not None:
        tasks = [t for t in tasks if t["is_overdue"] is overdue]
    return tasks


@router.post("/teams/{team_id}/tasks", status_code=status.HTTP_201_CREATED)
def create_task(
    team_id: str,
    body: TaskCreateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Create a task in a team (leaders only)."""
    require_leader(team_id, user_id)
    """Create a task in a team (any team member)."""
    require_membership(team_id, user_id)
    _validate_assignee_in_team(team_id, body.assignee_id)

    created = db_post(
        "tasks",
        {
            "team_id": team_id,
            "title": body.title,
            "description": body.description,
            "assignee_id": body.assignee_id,
            "priority": body.priority,
            "status": "pending",
            "due_date": body.due_date.isoformat() if body.due_date else None,
            "created_by": user_id,
        },
    )[0]

    actor_name = _get_actor_name(user_id)
    _log_activity(
        team_id=team_id,
        actor_id=user_id,
        task_id=created["id"],
        action="task_created",
        summary=f"{actor_name} created {created['title']}",
    )
    if body.assignee_id:
        assignee_name = _get_actor_name(body.assignee_id)
        _log_activity(
            team_id=team_id,
            actor_id=user_id,
            task_id=created["id"],
            action="task_assigned",
            summary=f"{actor_name} assigned {created['title']} to {assignee_name}",
        )

    return _format_tasks([_get_task_or_404(created["id"])])[0]


@router.get("/tasks/{task_id}")
def get_task_detail(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Get a single task's details (team members only)."""
    task = _get_task_or_404(task_id)
    membership = require_membership(task["team_id"], user_id)
    formatted = _format_tasks([task])[0]
    formatted["my_role"] = membership["role"]
    return formatted


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: str,
    body: TaskUpdateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Edit a task (leaders only)."""
    existing = _get_task_or_404(task_id)
    require_leader(existing["team_id"], user_id)

    updates: dict = {}
    if body.title is not None:
        updates["title"] = body.title
    if body.description is not None:
        updates["description"] = body.description
    if body.priority is not None:
        updates["priority"] = body.priority
    if body.status is not None:
        updates["status"] = body.status

    if body.clear_assignee:
        updates["assignee_id"] = None
    elif body.assignee_id is not None:
        _validate_assignee_in_team(existing["team_id"], body.assignee_id)
        updates["assignee_id"] = body.assignee_id

    if body.clear_due_date:
        updates["due_date"] = None
    elif body.due_date is not None:
        updates["due_date"] = body.due_date.isoformat()

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No fields provided to update",
        )

    updates["updated_at"] = datetime.now(timezone.utc).isoformat()

    db_patch("tasks", params={"id": f"eq.{task_id}"}, json_body=updates)

    actor_name = _get_actor_name(user_id)
    new_title = updates.get("title", existing["title"])

    if "assignee_id" in updates and updates["assignee_id"] != existing.get("assignee_id"):
        if updates["assignee_id"]:
            assignee_name = _get_actor_name(updates["assignee_id"])
            _log_activity(
                team_id=existing["team_id"],
                actor_id=user_id,
                task_id=task_id,
                action="task_assigned",
                summary=f"{actor_name} assigned {new_title} to {assignee_name}",
            )
        else:
            _log_activity(
                team_id=existing["team_id"],
                actor_id=user_id,
                task_id=task_id,
                action="task_unassigned",
                summary=f"{actor_name} unassigned {new_title}",
            )

    if "status" in updates and updates["status"] != existing["status"]:
        _log_activity(
            team_id=existing["team_id"],
            actor_id=user_id,
            task_id=task_id,
            action="task_status_changed",
            summary=_status_summary(actor_name, new_title, updates["status"]),
        )

    other_keys = set(updates.keys()) - {"assignee_id", "status", "updated_at"}
    if other_keys:
        _log_activity(
            team_id=existing["team_id"],
            actor_id=user_id,
            task_id=task_id,
            action="task_updated",
            summary=f"{actor_name} updated {new_title}",
        )

    return _format_tasks([_get_task_or_404(task_id)])[0]


@router.patch("/tasks/{task_id}/status")
def update_task_status(
    task_id: str,
    body: TaskStatusIn,
    user_id: str = Depends(get_current_user_id),
):
    """Change task status (team leader or the assigned member only)."""
    existing = _get_task_or_404(task_id)
    membership = require_membership(existing["team_id"], user_id)

    is_leader = membership["role"] == "leader"
    is_assignee = existing.get("assignee_id") == user_id
    if not (is_leader or is_assignee):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a team leader or the assigned member can change task status",
        )

    if body.status != existing["status"]:
        db_patch(
            "tasks",
            params={"id": f"eq.{task_id}"},
            json_body={
                "status": body.status,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        actor_name = _get_actor_name(user_id)
        _log_activity(
            team_id=existing["team_id"],
            actor_id=user_id,
            task_id=task_id,
            action="task_status_changed",
            summary=_status_summary(actor_name, existing["title"], body.status),
        )

    return _format_tasks([_get_task_or_404(task_id)])[0]


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Delete a task (leaders only) and log the deletion."""
    existing = _get_task_or_404(task_id)
    require_leader(existing["team_id"], user_id)

    actor_name = _get_actor_name(user_id)
    _log_activity(
        team_id=existing["team_id"],
        actor_id=user_id,
        task_id=None,
        action="task_deleted",
        summary=f"{actor_name} deleted {existing['title']}",
    )
    db_delete("tasks", params={"id": f"eq.{task_id}"})
    return None

