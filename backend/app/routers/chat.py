from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.db import db_get, db_post, db_upsert
from app.routers.tasks import _get_actor_name, _get_profiles_map
from app.routers.teams import require_membership

router = APIRouter(prefix="/teams/{team_id}", tags=["chat"])

PAGE_SIZE = 50


class MessageCreateIn(BaseModel):
    body: str

    @field_validator("body")
    @classmethod
    def validate_body(cls, v: str) -> str:
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 2000):
            raise ValueError("Message must be between 1 and 2000 characters")
        return cleaned


@router.get("/messages")
def list_messages(
    team_id: str,
    before: str | None = Query(default=None),
    user_id: str = Depends(get_current_user_id),
):
    """Return up to 50 chat messages (newest page, ordered oldest-to-newest for display)."""
    require_membership(team_id, user_id)

    params: dict[str, str] = {
        "team_id": f"eq.{team_id}",
        "select": "id,team_id,user_id,body,created_at",
        "order": "created_at.desc",
        "limit": str(PAGE_SIZE + 1),
    }
    if before:
        params["created_at"] = f"lt.{before}"

    rows = db_get("messages", params=params)
    has_more = len(rows) > PAGE_SIZE
    page = rows[:PAGE_SIZE]
    page.reverse()  # chronological order for chat UI

    profiles = _get_profiles_map([r["user_id"] for r in page])
    messages = [
        {
            "id": r["id"],
            "team_id": r["team_id"],
            "user_id": r["user_id"],
            "user_name": profiles.get(r["user_id"], "Student"),
            "body": r["body"],
            "created_at": r["created_at"],
        }
        for r in page
    ]
    next_before = messages[0]["created_at"] if has_more and messages else None
    return {
        "messages": messages,
        "has_more": has_more,
        "next_before": next_before,
    }


@router.post("/messages", status_code=status.HTTP_201_CREATED)
def send_message(
    team_id: str,
    body: MessageCreateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Send a chat message to the team (team members only)."""
    require_membership(team_id, user_id)

    created = db_post(
        "messages",
        {
            "team_id": team_id,
            "user_id": user_id,
            "body": body.body,
        },
    )[0]

    sender_name = _get_actor_name(user_id)
    db_upsert(
        "chat_reads",
        {
            "team_id": team_id,
            "user_id": user_id,
            "last_read_at": created["created_at"],
        },
        on_conflict="team_id,user_id",
    )

    return {
        "id": created["id"],
        "team_id": created["team_id"],
        "user_id": created["user_id"],
        "user_name": sender_name,
        "body": created["body"],
        "created_at": created["created_at"],
    }


@router.post("/messages/read")
def mark_messages_read(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Mark all current team chat messages as read for the signed-in member."""
    require_membership(team_id, user_id)
    now_iso = datetime.now(timezone.utc).isoformat()
    db_upsert(
        "chat_reads",
        {
            "team_id": team_id,
            "user_id": user_id,
            "last_read_at": now_iso,
        },
        on_conflict="team_id,user_id",
    )
    return {"last_read_at": now_iso}


@router.get("/unread")
def get_unread_count(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Return unread message count for the signed-in member in this team."""
    require_membership(team_id, user_id)

    read_rows = db_get(
        "chat_reads",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{user_id}",
            "select": "last_read_at",
        },
    )
    last_read_at = read_rows[0]["last_read_at"] if read_rows else None

    msg_params: dict[str, str] = {
        "team_id": f"eq.{team_id}",
        "user_id": f"neq.{user_id}",
        "select": "id",
    }
    if last_read_at:
        msg_params["created_at"] = f"gt.{last_read_at}"

    unread_rows = db_get("messages", params=msg_params)
    return {"unread_count": len(unread_rows), "last_read_at": last_read_at}

