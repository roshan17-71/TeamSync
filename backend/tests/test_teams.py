from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeStore:
    """In-memory store simulating Supabase tables for team permission tests."""

    def __init__(self):
        self.profiles = {
            "leader-1": {"id": "leader-1", "name": "Aman"},
            "member-2": {"id": "member-2", "name": "Priya"},
            "outsider-3": {"id": "outsider-3", "name": "Rohan"},
        }
        self.teams = []
        self.team_members = []
        self.fail_member_insert = False

    def db_get(self, table: str, params: dict | None = None):
        params = params or {}
        if table == "teams":
            rows = list(self.teams)
            if "id" in params:
                tid = params["id"].removeprefix("eq.")
                rows = [t for t in rows if t["id"] == tid]
            if "invite_code" in params:
                code = params["invite_code"].removeprefix("eq.")
                rows = [t for t in rows if t["invite_code"] == code]
            return rows

        if table == "team_members":
            rows = list(self.team_members)
            if "team_id" in params:
                val = params["team_id"]
                if val.startswith("eq."):
                    tid = val.removeprefix("eq.")
                    rows = [m for m in rows if m["team_id"] == tid]
                elif val.startswith("in.("):
                    tids = set(val[4:-1].split(","))
                    rows = [m for m in rows if m["team_id"] in tids]
            if "user_id" in params:
                uid = params["user_id"].removeprefix("eq.")
                rows = [m for m in rows if m["user_id"] == uid]
            if "role" in params:
                role = params["role"].removeprefix("eq.")
                rows = [m for m in rows if m["role"] == role]

            select = params.get("select", "")
            if "team:teams" in select:
                out = []
                for m in rows:
                    team = next((t for t in self.teams if t["id"] == m["team_id"]), None)
                    out.append({**m, "team": team})
                return out
            if "profile:profiles" in select:
                out = []
                for m in rows:
                    prof = self.profiles.get(m["user_id"], {"id": m["user_id"], "name": "Student"})
                    out.append({**m, "profile": prof})
                return out
            return rows
        return []

    def db_post(self, table: str, json_body: dict):
        if table == "teams":
            if any(t["invite_code"] == json_body["invite_code"] for t in self.teams):
                raise HTTPException(status_code=409, detail="Resource already exists")
            row = {
                "id": f"team-{len(self.teams) + 1}",
                "name": json_body["name"],
                "description": json_body.get("description", ""),
                "invite_code": json_body["invite_code"],
                "created_by": json_body["created_by"],
                "created_at": "2026-12-23T00:00:00Z",
            }
            self.teams.append(row)
            return [row]

        if table == "team_members":
            if self.fail_member_insert:
                raise RuntimeError("Simulated DB failure")
            row = {
                "team_id": json_body["team_id"],
                "user_id": json_body["user_id"],
                "role": json_body["role"],
                "joined_at": "2026-12-23T00:00:00Z",
            }
            self.team_members.append(row)
            return [row]
        return []

    def db_patch(self, table: str, params: dict, json_body: dict):
        if table == "teams":
            tid = params["id"].removeprefix("eq.")
            for t in self.teams:
                if t["id"] == tid:
                    t.update(json_body)
                    return [t]
        if table == "team_members":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            for m in self.team_members:
                if m["team_id"] == tid and m["user_id"] == uid:
                    m.update(json_body)
                    return [m]
        return []

    def db_delete(self, table: str, params: dict):
        if table == "teams":
            tid = params["id"].removeprefix("eq.")
            deleted = [t for t in self.teams if t["id"] == tid]
            self.teams = [t for t in self.teams if t["id"] != tid]
            return deleted
        if table == "team_members":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            deleted = [
                m for m in self.team_members if m["team_id"] == tid and m["user_id"] == uid
            ]
            self.team_members = [
                m
                for m in self.team_members
                if not (m["team_id"] == tid and m["user_id"] == uid)
            ]
            return deleted
        return []


def _patch_store(monkeypatch, store: FakeStore):
    monkeypatch.setattr("app.routers.teams.db_get", store.db_get)
    monkeypatch.setattr("app.routers.teams.db_post", store.db_post)
    monkeypatch.setattr("app.routers.teams.db_patch", store.db_patch)
    monkeypatch.setattr("app.routers.teams.db_delete", store.db_delete)


def test_atomic_team_creation_rolls_back_on_failure(monkeypatch):
    store = FakeStore()
    store.fail_member_insert = True
    _patch_store(monkeypatch, store)
    _as_user("leader-1")
    try:
        res = client.post("/teams", json={"name": "Alpha", "description": "Test"})
        assert res.status_code == 500
        assert store.teams == []
    finally:
        app.dependency_overrides.clear()


def test_team_lifecycle_and_permissions(monkeypatch):
    store = FakeStore()
    _patch_store(monkeypatch, store)

    try:
        # 1. Leader creates team -> gets 8-char invite code and leader role
        _as_user("leader-1")
        create_res = client.post(
            "/teams",
            json={"name": "Capstone Alpha", "description": "Semester project"},
        )
        assert create_res.status_code == 201
        team = create_res.json()
        assert len(team["invite_code"]) == 8
        assert team["role"] == "leader"
        team_id = team["id"]
        code = team["invite_code"]

        # 2. Wrong invite code -> 404
        _as_user("member-2")
        bad_join = client.post("/teams/join", json={"invite_code": "WRONG999"})
        assert bad_join.status_code == 404

        # 3. Second account joins with valid code -> 200
        join_res = client.post("/teams/join", json={"invite_code": code.lower()})
        assert join_res.status_code == 200
        assert join_res.json()["role"] == "member"
        assert join_res.json()["member_count"] == 2

        # 4. Repeated join with same code -> 409
        repeat_join = client.post("/teams/join", json={"invite_code": code})
        assert repeat_join.status_code == 409

        # 5. Outsider cannot open the team, even with its ID -> 404
        _as_user("outsider-3")
        outsider_get = client.get(f"/teams/{team_id}")
        assert outsider_get.status_code == 404

        # 6. Regular member cannot edit team, change roles, or remove anyone -> 403
        _as_user("member-2")
        assert (
            client.patch(f"/teams/{team_id}", json={"name": "Hacked"}).status_code
            == 403
        )
        assert (
            client.patch(
                f"/teams/{team_id}/members/leader-1", json={"role": "member"}
            ).status_code
            == 403
        )
        assert (
            client.delete(f"/teams/{team_id}/members/leader-1").status_code == 403
        )

        # 7. Last leader cannot leave or be demoted -> 400
        _as_user("leader-1")
        assert client.delete(f"/teams/{team_id}/members/me").status_code == 400
        assert (
            client.patch(
                f"/teams/{team_id}/members/leader-1", json={"role": "member"}
            ).status_code
            == 400
        )

        # 8. Leader promotes member-2, then leader-1 can leave
        promote = client.patch(
            f"/teams/{team_id}/members/member-2", json={"role": "leader"}
        )
        assert promote.status_code == 200
        assert promote.json()["role"] == "leader"

        leave = client.delete(f"/teams/{team_id}/members/me")
        assert leave.status_code == 204
    finally:
        app.dependency_overrides.clear()

