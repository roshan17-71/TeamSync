"""Seed script to populate TeamSync with demo users, a team, tasks, comments, and activity.

Usage (from backend/):
    .\.venv\Scripts\python.exe seed_demo.py
"""

from datetime import date, timedelta
import httpx

from app.config import get_settings
from app.db import db_get, db_post
from app.routers.teams import generate_invite_code


def _create_or_get_user(email: str, password: str, name: str) -> str:
    settings = get_settings()
    settings.validate()
    headers = {
        "apikey": settings.supabase_secret_key,
        "Authorization": f"Bearer {settings.supabase_secret_key}",
        "Content-Type": "application/json",
    }

    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            f"{settings.supabase_url}/auth/v1/admin/users",
            headers=headers,
            json={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"name": name},
            },
        )
        if resp.status_code in (200, 201):
            return resp.json()["id"]

        # If user already exists, look up by listing users
        list_resp = client.get(
            f"{settings.supabase_url}/auth/v1/admin/users",
            headers=headers,
        )
        list_resp.raise_for_status()
        for u in list_resp.json().get("users", []):
            if u.get("email") == email:
                return u["id"]

    raise RuntimeError(f"Could not create or find demo user {email}")


def main() -> None:
    print("Seeding TeamSync demo data...")

    aman_id = _create_or_get_user("aman@teamsync.demo", "Password123!", "Aman Sharma")
    priya_id = _create_or_get_user("priya@teamsync.demo", "Password123!", "Priya Nair")

    existing_teams = db_get(
        "teams",
        params={"name": "eq.Capstone Alpha", "created_by": f"eq.{aman_id}"},
    )
    if existing_teams:
        team = existing_teams[0]
        print(f"Demo team already exists (invite code: {team['invite_code']}). Skipping.")
        return

    code = generate_invite_code()
    team = db_post(
        "teams",
        {
            "name": "Capstone Alpha",
            "description": "Final-year mobile app project workspace",
            "invite_code": code,
            "created_by": aman_id,
        },
    )[0]
    team_id = team["id"]

    db_post(
        "team_members",
        [
            {"team_id": team_id, "user_id": aman_id, "role": "leader"},
            {"team_id": team_id, "user_id": priya_id, "role": "member"},
        ],
    )

    today = date.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    tomorrow = (today + timedelta(days=1)).isoformat()

    t1 = db_post(
        "tasks",
        {
            "team_id": team_id,
            "title": "Design UI",
            "description": "Finalize color palette and reusable components",
            "assignee_id": priya_id,
            "priority": "high",
            "status": "completed",
            "due_date": yesterday,
            "created_by": aman_id,
        },
    )[0]
    t2 = db_post(
        "tasks",
        {
            "team_id": team_id,
            "title": "Build API endpoints",
            "description": "Implement tasks, comments, and dashboard routes",
            "assignee_id": priya_id,
            "priority": "high",
            "status": "in_progress",
            "due_date": tomorrow,
            "created_by": aman_id,
        },
    )[0]
    db_post(
        "tasks",
        {
            "team_id": team_id,
            "title": "Prepare demo slides",
            "description": "Summarize architecture and live walkthrough",
            "assignee_id": aman_id,
            "priority": "medium",
            "status": "pending",
            "due_date": yesterday,
            "created_by": aman_id,
        },
    )
    db_post(
        "tasks",
        {
            "team_id": team_id,
            "title": "Write user guide",
            "description": "Document setup and invite flow",
            "assignee_id": None,
            "priority": "low",
            "status": "pending",
            "due_date": None,
            "created_by": aman_id,
        },
    )

    db_post(
        "comments",
        {
            "task_id": t2["id"],
            "user_id": priya_id,
            "body": "API routes are almost ready for testing!",
        },
    )

    db_post(
        "activity_logs",
        [
            {
                "team_id": team_id,
                "actor_id": aman_id,
                "task_id": t1["id"],
                "action": "task_created",
                "summary": "Aman Sharma created Design UI",
            },
            {
                "team_id": team_id,
                "actor_id": priya_id,
                "task_id": t1["id"],
                "action": "task_status_changed",
                "summary": "Priya Nair completed Design UI",
            },
            {
                "team_id": team_id,
                "actor_id": priya_id,
                "task_id": t2["id"],
                "action": "comment_added",
                "summary": "Priya Nair commented on Build API endpoints",
            },
        ],
    )

    print("Demo data created!")
    print(f"Team: Capstone Alpha | Invite Code: {code}")
    print("Leader: aman@teamsync.demo / Password123!")
    print("Member: priya@teamsync.demo / Password123!")


if __name__ == "__main__":
    main()

