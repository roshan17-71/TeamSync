from datetime import timedelta
from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app
from app.routers.tasks import today_ist

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeDashboardStore:
    def __init__(self):
        today = today_ist()
        yesterday = (today - timedelta(days=1)).isoformat()
        tomorrow = (today + timedelta(days=1)).isoformat()

        self.profiles = {
            "user-1": {"id": "user-1", "name": "Aman"},
            "user-2": {"id": "user-2", "name": "Priya"},
            "new-user": {"id": "new-user", "name": "Newbie"},
        }
        self.team_members = [
            {"team_id": "team-1", "user_id": "user-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "user-2", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.tasks = [
            {
                "id": "t1",
                "team_id": "team-1",
                "title": "Overdue task",
                "description": "",
                "assignee_id": "user-1",
                "priority": "high",
                "status": "pending",
                "due_date": yesterday,
                "created_by": "user-1",
                "created_at": "2026-12-23T00:00:00Z",
                "updated_at": "2026-12-23T03:00:00Z",
            },
            {
                "id": "t2",
                "team_id": "team-1",
                "title": "Due tomorrow",
                "description": "",
                "assignee_id": "user-1",
                "priority": "medium",
                "status": "in_progress",
                "due_date": tomorrow,
                "created_by": "user-1",
                "created_at": "2026-12-23T00:00:00Z",
                "updated_at": "2026-12-23T02:00:00Z",
            },
            {
                "id": "t3",
                "team_id": "team-1",
                "title": "Finished task",
                "description": "",
                "assignee_id": "user-2",
                "priority": "low",
                "status": "completed",
                "due_date": yesterday,
                "created_by": "user-1",
                "created_at": "2026-12-23T00:00:00Z",
                "updated_at": "2026-12-23T01:00:00Z",
            },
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
            rows = list(self.team_members)
            if "team_id" in params:
                tid = params["team_id"].removeprefix("eq.")
                rows = [m for m in rows if m["team_id"] == tid]
            if "user_id" in params:
                uid = params["user_id"].removeprefix("eq.")
                rows = [m for m in rows if m["user_id"] == uid]
            if "profile:profiles" in params.get("select", ""):
                return [{**m, "profile": self.profiles.get(m["user_id"])} for m in rows]
            return rows

        if table == "tasks":
            rows = list(self.tasks)
            if "team_id" in params:
                tid = params["team_id"].removeprefix("eq.")
                rows = [t for t in rows if t["team_id"] == tid]
            if "assignee_id" in params:
                uid = params["assignee_id"].removeprefix("eq.")
                rows = [t for t in rows if t["assignee_id"] == uid]
            return [{**t, "team": {"id": "team-1", "name": "Capstone"}} for t in rows]
        return []


def _patch_store(monkeypatch, store: FakeDashboardStore):
    for mod in ("app.routers.dashboard", "app.routers.tasks", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)


def test_dashboard_and_progress(monkeypatch):
    store = FakeDashboardStore()
    _patch_store(monkeypatch, store)

    try:
        # 1. Dashboard for user-1 (1 team, 2 pending [pending + in_progress], 0 completed, 1 overdue)
        _as_user("user-1")
        dash = client.get("/me/dashboard")
        assert dash.status_code == 200
        body = dash.json()
        assert body["user_name"] == "Aman"
        assert body["counts"] == {"teams": 1, "pending": 2, "completed": 0, "overdue": 1}
        assert len(body["due_soon_tasks"]) == 1
        assert body["due_soon_tasks"][0]["id"] == "t2"

        # 2. Team progress (1 of 3 completed = 33%)
        prog = client.get("/teams/team-1/progress")
        assert prog.status_code == 200
        p = prog.json()
        assert p["total_tasks"] == 3
        assert p["completed_tasks"] == 1
        assert p["completion_percent"] == 33
        assert len(p["members"]) == 2

        # 3. Outsider cannot view team progress -> 404
        _as_user("new-user")
        assert client.get("/teams/team-1/progress").status_code == 404

        # 4. New user dashboard has all zeros
        new_dash = client.get("/me/dashboard")
        assert new_dash.status_code == 200
        assert new_dash.json()["counts"] == {"teams": 0, "pending": 0, "completed": 0, "overdue": 0}
    finally:
        app.dependency_overrides.clear()

