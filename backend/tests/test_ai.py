from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeAiStore:
    def __init__(self):
        self.profiles = {
            "user-1": {"id": "user-1", "name": "Aman"},
            "user-2": {"id": "user-2", "name": "Priya"},
        }
        self.team_members = [
            {"team_id": "team-1", "user_id": "user-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.teams = [{"id": "team-1", "github_repo": None}]
        self.tasks = []
        self.comments = []
        self.messages = []
        self.chat_reads = {}
        self.ai_summaries = []

    def db_get(self, table: str, params: dict | None = None):
        params = params or {}
        if table == "profiles":
            val = params["id"]
            if val.startswith("in.("):
                uids = set(val[4:-1].split(","))
                return [p for uid, p in self.profiles.items() if uid in uids]
            uid = val.removeprefix("eq.")
            prof = self.profiles.get(uid)
            return [prof] if prof else []
        if table == "team_members":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            return [m for m in self.team_members if m["team_id"] == tid and m["user_id"] == uid]
        if table == "teams":
            tid = params["id"].removeprefix("eq.")
            return [t for t in self.teams if t["id"] == tid]
        if table == "tasks":
            tid = params["team_id"].removeprefix("eq.")
            return [t for t in self.tasks if t["team_id"] == tid]
        if table == "comments":
            return list(self.comments)
        if table == "messages":
            tid = params["team_id"].removeprefix("eq.")
            rows = [m for m in self.messages if m["team_id"] == tid]
            rows.sort(key=lambda m: m["created_at"], reverse=True)
            if "limit" in params:
                rows = rows[: int(params["limit"])]
            return rows
        if table == "chat_reads":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            row = self.chat_reads.get((tid, uid))
            return [row] if row else []
        if table == "ai_summaries":
            rows = [s for s in self.ai_summaries if s["user_id"] == params["user_id"].removeprefix("eq.")]
            if "source_key" in params:
                sk = params["source_key"].removeprefix("eq.")
                rows = [s for s in rows if s["source_key"] == sk]
            return rows
        return []

    def db_post(self, table: str, json_body: dict):
        if table == "ai_summaries":
            row = {"id": f"sum-{len(self.ai_summaries) + 1}", **json_body}
            self.ai_summaries.append(row)
            return [row]
        return []


def _patch_store(monkeypatch, store: FakeAiStore):
    for mod in ("app.routers.ai", "app.routers.tasks", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)
    monkeypatch.setattr("app.routers.ai.db_post", store.db_post)


def test_ai_empty_long_chat_caching_limit_and_provider_down(monkeypatch):
    store = FakeAiStore()
    _patch_store(monkeypatch, store)

    try:
        # 1. Outsider is blocked -> 404
        _as_user("outsider-9")
        assert client.post("/teams/team-1/ai/catch-up").status_code == 404

        # 2. Empty chat / no tasks returns empty=True without calling AI
        _as_user("user-1")
        empty_chat = client.post("/teams/team-1/ai/chat-summary", json={"mode": "last_24h"})
        assert empty_chat.status_code == 200
        assert empty_chat.json()["empty"] is True

        empty_catch = client.post("/teams/team-1/ai/catch-up")
        assert empty_catch.status_code == 200
        assert empty_catch.json()["empty"] is True

        # 3. Long chat (250 messages, mixed languages) is capped at 200 messages & cached
        for i in range(250):
            store.messages.append(
                {
                    "id": f"m-{i}",
                    "team_id": "team-1",
                    "user_id": "user-2",
                    "body": f"Message {i} — kal milte hain!",
                    "created_at": f"2026-12-24T00:00:{i:03d}Z",
                }
            )

        ai_calls = {"count": 0}

        def fake_gen(prompt: str) -> str:
            ai_calls["count"] += 1
            return "Decisions:\n- Meet tomorrow\n\nActions for you:\n- None\n\nOpen questions:\n- None"

        monkeypatch.setattr("app.routers.ai.generate_summary", fake_gen)

        r1 = client.post("/teams/team-1/ai/chat-summary", json={"mode": "last_24h"})
        assert r1.status_code == 200
        assert r1.json()["message_count"] == 200
        assert r1.json()["cached"] is False
        assert r1.json()["remaining_today"] == 9

        # Second identical call hits cache -> does NOT call AI or consume quota
        r2 = client.post("/teams/team-1/ai/chat-summary", json={"mode": "last_24h"})
        assert r2.status_code == 200
        assert r2.json()["cached"] is True
        assert ai_calls["count"] == 1

        # 4. Daily limit of 10 new summaries
        for k in range(9):
            store.ai_summaries.append(
                {
                    "id": f"extra-{k}",
                    "team_id": "team-1",
                    "user_id": "user-1",
                    "kind": "chat",
                    "source_key": f"other-{k}",
                    "summary": "x",
                }
            )
        limit_res = client.post("/teams/team-1/ai/chat-summary", json={"mode": "unread"})
        assert limit_res.status_code == 429

        # 5. Provider down returns 503 cleanly
        store.ai_summaries.clear()

        def failing_gen(prompt: str):
            raise HTTPException(status_code=503, detail="AI service is temporarily unreachable.")

        monkeypatch.setattr("app.routers.ai.generate_summary", failing_gen)
        down_res = client.post("/teams/team-1/ai/chat-summary", json={"mode": "unread"})
        assert down_res.status_code == 503
    finally:
        app.dependency_overrides.clear()

