import hashlib
from datetime import datetime, timedelta, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth import get_current_user_id
from app.db import db_get, db_post
from app.routers.github import _cache_get, _github_get
from app.routers.tasks import IST, _get_actor_name, _get_profiles_map, today_ist
from app.routers.teams import require_membership
from app.services.ai_service import generate_summary

router = APIRouter(prefix="/teams/{team_id}/ai", tags=["ai"])

DAILY_LIMIT = 10
MAX_CHAT_MESSAGES = 200


class ChatSummaryIn(BaseModel):
    mode: Literal["unread", "last_24h"] = "unread"


def _today_start_utc_iso() -> str:
    today = today_ist()
    midnight_ist = datetime(today.year, today.month, today.day, tzinfo=IST)
    return midnight_ist.astimezone(timezone.utc).isoformat()


def _count_today_summaries(user_id: str) -> int:
    rows = db_get(
        "ai_summaries",
        params={
            "user_id": f"eq.{user_id}",
            "created_at": f"gte.{_today_start_utc_iso()}",
            "select": "id",
        },
    )
    return len(rows)


def _find_cached_summary(
    team_id: str, user_id: str, kind: str, source_key: str
) -> str | None:
    rows = db_get(
        "ai_summaries",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{user_id}",
            "kind": f"eq.{kind}",
            "source_key": f"eq.{source_key}",
            "select": "summary",
            "order": "created_at.desc",
            "limit": "1",
        },
    )
    return rows[0]["summary"] if rows else None


def _hash_key(*parts: str) -> str:
    joined = "|".join(parts)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def _fetch_recent_commits_for_team(team_id: str) -> list[str]:
    teams = db_get(
        "teams",
        params={"id": f"eq.{team_id}", "select": "github_repo"},
    )
    repo = teams[0].get("github_repo") if teams else None
    if not repo:
        return []

    cached = _cache_get(repo, "commits", "")
    if cached and isinstance(cached.get("items"), list):
        return [
            f"- {c['sha']} ({c['author']}): {c['message']}"
            for c in cached["items"][:10]
        ]

    try:
        resp = _github_get(f"/repos/{repo}/commits", params={"per_page": "10"})
        if resp.status_code == 200:
            lines = []
            for c in resp.json()[:10]:
                sha = c.get("sha", "")[:7]
                author = c.get("commit", {}).get("author", {}).get("name", "Unknown")
                msg = (c.get("commit", {}).get("message") or "").splitlines()[0]
                lines.append(f"- {sha} ({author}): {msg}")
            return lines
    except HTTPException:
        pass
    return []


@router.post("/catch-up")
def catch_up(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Summarize user's open tasks, deadlines, recent comments, chat, and commits for this team."""
    require_membership(team_id, user_id)
    user_name = _get_actor_name(user_id)

    # 1. User's open tasks in this team
    open_tasks = db_get(
        "tasks",
        params={
            "team_id": f"eq.{team_id}",
            "assignee_id": f"eq.{user_id}",
            "status": "neq.completed",
            "select": "id,title,priority,status,due_date",
            "order": "due_date.asc.nullslast",
        },
    )

    # 2. Recent comments on this team's tasks
    team_tasks = db_get(
        "tasks",
        params={"team_id": f"eq.{team_id}", "select": "id,title"},
    )
    task_title_by_id = {t["id"]: t["title"] for t in team_tasks}
    comment_rows = []
    if task_title_by_id:
        tid_list = ",".join(task_title_by_id.keys())
        comment_rows = db_get(
            "comments",
            params={
                "task_id": f"in.({tid_list})",
                "select": "id,task_id,user_id,body,created_at",
                "order": "created_at.desc",
                "limit": "20",
            },
        )
        comment_rows.reverse()

    # 3. Recent team chat messages
    msg_rows = db_get(
        "messages",
        params={
            "team_id": f"eq.{team_id}",
            "select": "id,user_id,body,created_at",
            "order": "created_at.desc",
            "limit": "30",
        },
    )
    msg_rows.reverse()

    # 4. Recent GitHub commits (if linked)
    commit_lines = _fetch_recent_commits_for_team(team_id)

    if not open_tasks and not comment_rows and not msg_rows and not commit_lines:
        used = _count_today_summaries(user_id)
        return {
            "summary": "",
            "empty": True,
            "cached": False,
            "remaining_today": max(0, DAILY_LIMIT - used),
        }

    profiles = _get_profiles_map(
        [c["user_id"] for c in comment_rows] + [m["user_id"] for m in msg_rows]
    )

    task_lines = [
        f"- [{t['priority']} | {t['status']} | due {t['due_date'] or 'none'}] {t['title']}"
        for t in open_tasks
    ]
    comment_lines = [
        f"- {profiles.get(c['user_id'], 'Teammate')} on \"{task_title_by_id.get(c['task_id'], 'Task')}\": {c['body']}"
        for c in comment_rows
    ]
    chat_lines = [
        f"- {profiles.get(m['user_id'], 'Teammate')}: {m['body']}"
        for m in msg_rows
    ]

    prompt_data = (
        f"User: {user_name}\n\n"
        f"Open tasks assigned to {user_name}:\n"
        + ("\n".join(task_lines) if task_lines else "- None")
        + "\n\nRecent task comments:\n"
        + ("\n".join(comment_lines) if comment_lines else "- None")
        + "\n\nRecent team chat:\n"
        + ("\n".join(chat_lines) if chat_lines else "- None")
        + "\n\nRecent GitHub commits:\n"
        + ("\n".join(commit_lines) if commit_lines else "- None")
    )

    source_key = _hash_key("catch_up", team_id, user_id, prompt_data)
    cached_text = _find_cached_summary(team_id, user_id, "catch_up", source_key)
    used_today = _count_today_summaries(user_id)

    if cached_text is not None:
        return {
            "summary": cached_text,
            "empty": False,
            "cached": True,
            "remaining_today": max(0, DAILY_LIMIT - used_today),
        }

    if used_today >= DAILY_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily limit of 10 new AI summaries reached. Try again tomorrow.",
        )

    summary_text = generate_summary(prompt_data)
    db_post(
        "ai_summaries",
        {
            "team_id": team_id,
            "user_id": user_id,
            "kind": "catch_up",
            "source_key": source_key,
            "summary": summary_text,
        },
    )
    return {
        "summary": summary_text,
        "empty": False,
        "cached": False,
        "remaining_today": max(0, DAILY_LIMIT - (used_today + 1)),
    }


@router.post("/chat-summary")
def summarise_chat(
    team_id: str,
    body: ChatSummaryIn,
    user_id: str = Depends(get_current_user_id),
):
    """Summarize unread or last 24h team chat messages (capped at 200 messages)."""
    require_membership(team_id, user_id)

    msg_params: dict[str, str] = {
        "team_id": f"eq.{team_id}",
        "select": "id,user_id,body,created_at",
        "order": "created_at.desc",
        "limit": str(MAX_CHAT_MESSAGES),
    }

    if body.mode == "unread":
        # Capture unread starting point before messages are marked read
        read_rows = db_get(
            "chat_reads",
            params={
                "team_id": f"eq.{team_id}",
                "user_id": f"eq.{user_id}",
                "select": "last_read_at",
            },
        )
        if read_rows:
            msg_params["created_at"] = f"gt.{read_rows[0]['last_read_at']}"
    else:
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        msg_params["created_at"] = f"gte.{cutoff}"

    msg_rows = db_get("messages", params=msg_params)
    msg_rows.reverse()

    if not msg_rows:
        used = _count_today_summaries(user_id)
        return {
            "summary": "",
            "empty": True,
            "cached": False,
            "message_count": 0,
            "remaining_today": max(0, DAILY_LIMIT - used),
        }

    profiles = _get_profiles_map([m["user_id"] for m in msg_rows])
    chat_lines = [
        f"- {profiles.get(m['user_id'], 'Teammate')}: {m['body']}"
        for m in msg_rows
    ]
    prompt_data = (
        f"Summarize these {len(msg_rows)} team chat messages ({body.mode}):\n\n"
        + "\n".join(chat_lines)
    )

    msg_ids = ",".join(m["id"] for m in msg_rows)
    source_key = _hash_key("chat", team_id, user_id, body.mode, msg_ids)
    cached_text = _find_cached_summary(team_id, user_id, "chat", source_key)
    used_today = _count_today_summaries(user_id)

    if cached_text is not None:
        return {
            "summary": cached_text,
            "empty": False,
            "cached": True,
            "message_count": len(msg_rows),
            "remaining_today": max(0, DAILY_LIMIT - used_today),
        }

    if used_today >= DAILY_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily limit of 10 new AI summaries reached. Try again tomorrow.",
        )

    summary_text = generate_summary(prompt_data)
    db_post(
        "ai_summaries",
        {
            "team_id": team_id,
            "user_id": user_id,
            "kind": "chat",
            "source_key": source_key,
            "summary": summary_text,
        },
    )
    return {
        "summary": summary_text,
        "empty": False,
        "cached": False,
        "message_count": len(msg_rows),
        "remaining_today": max(0, DAILY_LIMIT - (used_today + 1)),
    }

