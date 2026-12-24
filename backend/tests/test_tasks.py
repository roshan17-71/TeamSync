from datetime import timedelta
from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app
from app.routers.tasks import today_ist

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeTaskStore:
    """In-memory store simulating profiles, teams, team_members, tasks, and activity_logs."""

    def __init__(self):
        self.profiles = {
            "leader-1": {"id": "leader-1", "name": "Aman"},
            "member-2": {"id": "member-2", "name": "Priya"},
            "member-3": {"id": "member-3", "name": "Neha"},
            "outsider-4": {"id": "outsider-4", "name": "Rohan"},
        }
        self.teams = [{"id": "team-1", "name": "Capstone Alpha"}]
        self.team_members = [
            {"team_id": "team-1", "user_id": "leader-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "member-2", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "member-3", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.tasks = []
        self.activity_logs = []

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
            return rows

        if table == "tasks":
            rows = list(self.tasks)
            if "id" in params:
                tid = params["id"].removeprefix("eq.")
                rows = [t for t in rows if t["id"] == tid]
            if "team_id" in params:
                tid = params["team_id"].removeprefix("eq.")
                rows = [t for t in rows if t["team_id"] == tid]
            if "assignee_id" in params:
                val = params["assignee_id"]
                if val == "is.null":
                    rows = [t for t in rows if t["assignee_id"] is None]
                else:
                    uid = val.removeprefix("eq.")
                    rows = [t for t in rows if t["assignee_id"] == uid]
            if "status" in params:
                st = params["status"].removeprefix("eq.")
                rows = [t for t in rows if t["status"] == st]
            if "priority" in params:
                pr = params["priority"].removeprefix("eq.")
                rows = [t for t in rows if t["priority"] == pr]

            enriched = []
            for t in rows:
                assignee = self.profiles.get(t["assignee_id"]) if t["assignee_id"] else None
                team = next((tm for tm in self.teams if tm["id"] == t["team_id"]), None)
                enriched.append({**t, "assignee": assignee, "team": team})
            return enriched
        return []

    def db_post(self, table: str, json_body: dict):
        if table == "tasks":
            row = {
                "id": f"task-{len(self.tasks) + 1}",
                **json_body,
                "created_at": "2026-12-23T00:00:00Z",
                "updated_at": "2026-12-23T00:00:00Z",
            }
            self.tasks.append(row)
            return [row]
        if table == "activity_logs":
            row = {"id": f"log-{len(self.activity_logs) + 1}", **json_body}
            self.activity_logs.append(row)
            return [row]
        return []

    def db_patch(self, table: str, params: dict, json_body: dict):
        if table == "tasks":
            tid = params["id"].removeprefix("eq.")
            for t in self.tasks:
                if t["id"] == tid:
                    t.update(json_body)
                    return [t]
        return []

    def db_delete(self, table: str, params: dict):
        if table == "tasks":
            tid = params["id"].removeprefix("eq.")
            deleted = [t for t in self.tasks if t["id"] == tid]
            self.tasks = [t for t in self.tasks if t["id"] != tid]
            return deleted
        return []


def _patch_store(monkeypatch, store: FakeTaskStore):
    for mod in ("app.routers.tasks", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)
    for fn in ("db_post", "db_patch", "db_delete"):
        monkeypatch.setattr(f"app.routers.tasks.{fn}", getattr(store, fn))


def test_task_permissions_filters_overdue_and_activity(monkeypatch):
    store = FakeTaskStore()
    _patch_store(monkeypatch, store)
    yesterday = (today_ist() - timedelta(days=1)).isoformat()
    tomorrow = (today_ist() + timedelta(days=1)).isoformat()

    try:
        # 1. Leader creates & assigns an overdue high-priority task to member-2
        _as_user("leader-1")
        r1 = client.post(
            "/teams/team-1/tasks",
            json={
                "title": "Design UI",
                "description": "Build screens",
                "assignee_id": "member-2",
                "priority": "high",
                "due_date": yesterday,
            },
        )
        assert r1.status_code == 201
        task1 = r1.json()
        assert task1["is_overdue"] is True
        assert task1["assignee_name"] == "Priya"

        # 2. Leader creates a second low-priority task due tomorrow
        r2 = client.post(
            "/teams/team-1/tasks",
            json={
                "title": "Write docs",
                "priority": "low",
                "due_date": tomorrow,
            },
        )
        assert r2.status_code == 201
        assert r2.json()["is_overdue"] is False

        # 3. Non-leader member cannot create, edit, or delete tasks -> 403
        # 3. Non-leader member CAN create a task, but cannot edit or delete tasks -> 403
        _as_user("member-2")
        m_create = client.post("/teams/team-1/tasks", json={"title": "Member task"})
        assert m_create.status_code == 201
        assert (
            client.post("/teams/team-1/tasks", json={"title": "Sneaky"}).status_code
            == 403
        )
        assert (
            client.patch(f"/tasks/{task1['id']}", json={"title": "Edited"}).status_code
            == 403
        )
        assert client.delete(f"/tasks/{task1['id']}").status_code == 403

        # 4. Assignee CAN change status -> 200 (and completed clears is_overdue)
        st_res = client.patch(
            f"/tasks/{task1['id']}/status", json={"status": "completed"}
        )
        assert st_res.status_code == 200
        assert st_res.json()["status"] == "completed"
        assert st_res.json()["is_overdue"] is False

        # 5. Another team member (not assignee, not leader) CANNOT change status -> 403
        _as_user("member-3")
        assert (
            client.patch(
                f"/tasks/{task1['id']}/status", json={"status": "pending"}
            ).status_code
            == 403
        )

        # 6. Outsider cannot view team tasks, view task detail, or change status -> 404
        _as_user("outsider-4")
        assert client.get("/teams/team-1/tasks").status_code == 404
        assert client.get(f"/tasks/{task1['id']}").status_code == 404
        assert (
            client.patch(
                f"/tasks/{task1['id']}/status", json={"status": "pending"}
            ).status_code
            == 404
        )

        # 7. Filters work together
        _as_user("member-2")
        filtered = client.get(
            "/teams/team-1/tasks?status=completed&priority=high&assignee_id=member-2"
        )
        assert filtered.status_code == 200
        assert len(filtered.json()) == 1
        assert filtered.json()[0]["id"] == task1["id"]

        # 8. My Tasks returns only member-2's assigned tasks
        my_tasks = client.get("/me/tasks")
        assert my_tasks.status_code == 200
        assert len(my_tasks.json()) == 1

        # 9. Leader deletes task -> 204 and activity log recorded
        _as_user("leader-1")
        del_res = client.delete(f"/tasks/{task1['id']}")
        assert del_res.status_code == 204

        actions = [log["action"] for log in store.activity_logs]
        assert "task_created" in actions
        assert "task_assigned" in actions
        assert "task_status_changed" in actions
        assert "task_deleted" in actions
    finally:
        app.dependency_overrides.clear()

