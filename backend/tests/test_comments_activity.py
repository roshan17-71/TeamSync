from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeCommentStore:
    def __init__(self):
        self.profiles = {
            "leader-1": {"id": "leader-1", "name": "Aman"},
            "member-2": {"id": "member-2", "name": "Priya"},
            "outsider-3": {"id": "outsider-3", "name": "Rohan"},
        }
        self.teams = [{"id": "team-1", "name": "Capstone"}]
        self.team_members = [
            {"team_id": "team-1", "user_id": "leader-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "member-2", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.tasks = [
            {
                "id": "task-1",
                "team_id": "team-1",
                "title": "Design UI",
                "description": "",
                "assignee_id": "member-2",
                "priority": "high",
                "status": "pending",
                "due_date": None,
                "created_by": "leader-1",
                "created_at": "2026-12-23T00:00:00Z",
                "updated_at": "2026-12-23T00:00:00Z",
            }
        ]
        self.comments = []
        self.activity_logs = [
            {
                "id": "log-1",
                "team_id": "team-1",
                "actor_id": "leader-1",
                "task_id": "task-1",
                "action": "task_created",
                "summary": "Aman created Design UI",
                "created_at": "2026-12-23T00:00:00Z",
            }
        ]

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
        if table == "tasks":
            tid = params["id"].removeprefix("eq.")
            return [
                {**t, "team": self.teams[0]}
                for t in self.tasks
                if t["id"] == tid
            ]
        if table == "comments":
            tid = params["task_id"].removeprefix("eq.")
            return [c for c in self.comments if c["task_id"] == tid]
        if table == "activity_logs":
            tid = params["team_id"].removeprefix("eq.")
            rows = [a for a in self.activity_logs if a["team_id"] == tid]
            return list(reversed(rows))
        return []

    def db_post(self, table: str, json_body: dict):
        if table == "comments":
            row = {
                "id": f"comment-{len(self.comments) + 1}",
                **json_body,
                "created_at": f"2026-12-23T00:0{len(self.comments) + 1}:00Z",
            }
            self.comments.append(row)
            return [row]
        if table == "activity_logs":
            row = {
                "id": f"log-{len(self.activity_logs) + 1}",
                **json_body,
                "created_at": f"2026-12-23T00:0{len(self.activity_logs) + 1}:00Z",
            }
            self.activity_logs.append(row)
            return [row]
        return []


def _patch_store(monkeypatch, store: FakeCommentStore):
    for mod in ("app.routers.comments", "app.routers.tasks", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)
    for mod in ("app.routers.comments", "app.routers.tasks"):
        monkeypatch.setattr(f"{mod}.db_post", store.db_post)


def test_comments_and_activity_permissions(monkeypatch):
    store = FakeCommentStore()
    _patch_store(monkeypatch, store)

    try:
        # 1. Member can post a comment -> 201
        _as_user("member-2")
        c1 = client.post("/tasks/task-1/comments", json={"body": "Started working on this!"})
        assert c1.status_code == 201
        assert c1.json()["user_name"] == "Priya"

        # 2. Blank comment fails validation -> 422
        assert client.post("/tasks/task-1/comments", json={"body": "   "}).status_code == 422

        # 3. Leader sees member's comment -> 200
        _as_user("leader-1")
        comments = client.get("/tasks/task-1/comments")
        assert comments.status_code == 200
        assert len(comments.json()) == 1
        assert comments.json()[0]["body"] == "Started working on this!"

        # 4. Activity is newest first and includes natural summary
        act = client.get("/teams/team-1/activity")
        assert act.status_code == 200
        logs = act.json()
        assert len(logs) == 2
        assert logs[0]["summary"] == "Priya commented on Design UI"
        assert logs[1]["summary"] == "Aman created Design UI"

        # 5. Outsider cannot read/post comments or read activity -> 404
        _as_user("outsider-3")
        assert client.get("/tasks/task-1/comments").status_code == 404
        assert client.post("/tasks/task-1/comments", json={"body": "Hi"}).status_code == 404
        assert client.get("/teams/team-1/activity").status_code == 404
    finally:
        app.dependency_overrides.clear()

