from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.db import db_get, db_post
from app.routers.tasks import _get_actor_name, _get_profiles_map, _get_task_or_404, _log_activity
from app.routers.teams import require_membership

router = APIRouter(tags=["comments", "activity"])


class CommentCreateIn(BaseModel):
    body: str

    @field_validator("body")
    @classmethod
    def validate_body(cls, v: str) -> str:
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 1000):
            raise ValueError("Comment must be between 1 and 1000 characters")
        return cleaned


@router.get("/tasks/{task_id}/comments")
def list_comments(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """List comments on a task (team members only, oldest first)."""
    task = _get_task_or_404(task_id)
    require_membership(task["team_id"], user_id)

    rows = db_get(
        "comments",
        params={
            "task_id": f"eq.{task_id}",
            "select": "id,task_id,user_id,body,created_at",
            "order": "created_at.asc",
        },
    )
    profiles = _get_profiles_map([r["user_id"] for r in rows])
    return [
        {
            "id": r["id"],
            "task_id": r["task_id"],
            "user_id": r["user_id"],
            "user_name": profiles.get(r["user_id"], "Student"),
            "body": r["body"],
            "created_at": r["created_at"],
        }
        for r in rows
    ]


@router.post("/tasks/{task_id}/comments", status_code=status.HTTP_201_CREATED)
def create_comment(
    task_id: str,
    body: CommentCreateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Post a comment on a task (any team member)."""
    task = _get_task_or_404(task_id)
    require_membership(task["team_id"], user_id)

    created = db_post(
        "comments",
        {
            "task_id": task_id,
            "user_id": user_id,
            "body": body.body,
        },
    )[0]

    actor_name = _get_actor_name(user_id)
    _log_activity(
        team_id=task["team_id"],
        actor_id=user_id,
        task_id=task_id,
        action="comment_added",
        summary=f"{actor_name} commented on {task['title']}",
    )

    return {
        "id": created["id"],
        "task_id": created["task_id"],
        "user_id": created["user_id"],
        "user_name": actor_name,
        "body": created["body"],
        "created_at": created["created_at"],
    }


@router.get("/teams/{team_id}/activity")
def list_team_activity(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Return recent team activity logs, newest first (team members only)."""
    require_membership(team_id, user_id)

    rows = db_get(
        "activity_logs",
        params={
            "team_id": f"eq.{team_id}",
            "select": "id,team_id,actor_id,task_id,action,summary,created_at",
            "order": "created_at.desc",
            "limit": "50",
        },
    )
    return rows

