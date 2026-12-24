from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeChatStore:
    def __init__(self):
        self.profiles = {
            "leader-1": {"id": "leader-1", "name": "Aman"},
            "member-2": {"id": "member-2", "name": "Priya"},
            "outsider-3": {"id": "outsider-3", "name": "Rohan"},
        }
        self.team_members = [
            {"team_id": "team-1", "user_id": "leader-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "member-2", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.messages = []
        self.chat_reads = {}
        self._counter = 0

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

        if table == "chat_reads":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            row = self.chat_reads.get((tid, uid))
            return [row] if row else []

        if table == "messages":
            tid = params["team_id"].removeprefix("eq.")
            rows = [m for m in self.messages if m["team_id"] == tid]
            if "user_id" in params and params["user_id"].startswith("neq."):
                excl = params["user_id"].removeprefix("neq.")
                rows = [m for m in rows if m["user_id"] != excl]
            if "created_at" in params:
                cond = params["created_at"]
                if cond.startswith("lt."):
                    ts = cond.removeprefix("lt.")
                    rows = [m for m in rows if m["created_at"] < ts]
                elif cond.startswith("gt."):
                    ts = cond.removeprefix("gt.")
                    rows = [m for m in rows if m["created_at"] > ts]
            rows.sort(key=lambda m: m["created_at"], reverse=True)
            if "limit" in params:
                rows = rows[: int(params["limit"])]
            return rows
        return []

    def db_post(self, table: str, json_body: dict):
        if table == "messages":
            self._counter += 1
            row = {
                "id": f"msg-{self._counter}",
                **json_body,
                "created_at": f"2026-12-24T00:00:{self._counter:02d}Z",
            }
            self.messages.append(row)
            return [row]
        return []

    def db_upsert(self, table: str, json_body: dict, on_conflict: str):
        if table == "chat_reads":
            key = (json_body["team_id"], json_body["user_id"])
            self.chat_reads[key] = dict(json_body)
            return [json_body]
        return []


def _patch_store(monkeypatch, store: FakeChatStore):
    for mod in ("app.routers.chat", "app.routers.tasks", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)
    monkeypatch.setattr("app.routers.chat.db_post", store.db_post)
    monkeypatch.setattr("app.routers.chat.db_upsert", store.db_upsert)


def test_chat_member_outsider_and_removed_member(monkeypatch):
    store = FakeChatStore()
    _patch_store(monkeypatch, store)

    try:
        # 1. Member sends a message -> 201
        _as_user("leader-1")
        send = client.post("/teams/team-1/messages", json={"body": "Hey team!"})
        assert send.status_code == 201
        assert send.json()["user_name"] == "Aman"

        # 2. Blank message fails validation -> 422
        assert client.post("/teams/team-1/messages", json={"body": "   "}).status_code == 422

        # 3. Second member sees 1 unread message, reads history, then marks read -> 0 unread
        _as_user("member-2")
        unread = client.get("/teams/team-1/unread")
        assert unread.status_code == 200
        assert unread.json()["unread_count"] == 1

        history = client.get("/teams/team-1/messages")
        assert history.status_code == 200
        assert len(history.json()["messages"]) == 1

        mark = client.post("/teams/team-1/messages/read")
        assert mark.status_code == 200
        assert client.get("/teams/team-1/unread").json()["unread_count"] == 0

        # 4. Outsider cannot read, send, or check unread -> 404
        _as_user("outsider-3")
        assert client.get("/teams/team-1/messages").status_code == 404
        assert client.post("/teams/team-1/messages", json={"body": "Spy"}).status_code == 404
        assert client.get("/teams/team-1/unread").status_code == 404

        # 5. Removed member loses access immediately -> 404
        store.team_members = [m for m in store.team_members if m["user_id"] != "member-2"]
        _as_user("member-2")
        assert client.get("/teams/team-1/messages").status_code == 404
        assert client.post("/teams/team-1/messages", json={"body": "Still here?"}).status_code == 404
    finally:
        app.dependency_overrides.clear()

