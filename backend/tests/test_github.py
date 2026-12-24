from fastapi.testclient import TestClient
import httpx

from app.auth import get_current_user_id
from app.main import app
from app.routers import github as github_router

client = TestClient(app)


def _as_user(user_id: str):
    app.dependency_overrides[get_current_user_id] = lambda: user_id


class FakeGitHubStore:
    def __init__(self):
        self.team_members = [
            {"team_id": "team-1", "user_id": "leader-1", "role": "leader", "joined_at": "2026-12-23T00:00:00Z"},
            {"team_id": "team-1", "user_id": "member-2", "role": "member", "joined_at": "2026-12-23T00:00:00Z"},
        ]
        self.teams = [{"id": "team-1", "github_repo": None}]

    def db_get(self, table: str, params: dict | None = None):
        params = params or {}
        if table == "team_members":
            tid = params["team_id"].removeprefix("eq.")
            uid = params["user_id"].removeprefix("eq.")
            return [m for m in self.team_members if m["team_id"] == tid and m["user_id"] == uid]
        if table == "teams":
            tid = params["id"].removeprefix("eq.")
            return [t for t in self.teams if t["id"] == tid]
        return []

    def db_patch(self, table: str, params: dict, json_body: dict):
        if table == "teams":
            tid = params["id"].removeprefix("eq.")
            for t in self.teams:
                if t["id"] == tid:
                    t.update(json_body)
                    return [t]
        return []


def test_github_permissions_caching_and_errors(monkeypatch):
    github_router._cache.clear()
    store = FakeGitHubStore()
    for mod in ("app.routers.github", "app.routers.teams"):
        monkeypatch.setattr(f"{mod}.db_get", store.db_get)
    monkeypatch.setattr("app.routers.github.db_patch", store.db_patch)

    calls = {"commits": 0}

    def fake_github_get(path: str, params: dict | None = None):
        if path == "/repos/org/private-repo":
            return httpx.Response(200, json={"full_name": "org/private-repo", "private": True})
        if path == "/repos/org/missing":
            return httpx.Response(404, json={"message": "Not Found"})
        if path == "/repos/octocat/Hello-World":
            return httpx.Response(
                200,
                json={
                    "full_name": "octocat/Hello-World",
                    "private": False,
                    "description": "Demo repo",
                    "stargazers_count": 42,
                    "forks_count": 10,
                    "default_branch": "main",
                    "html_url": "https://github.com/octocat/Hello-World",
                },
            )
        if path == "/repos/octocat/Hello-World/commits":
            calls["commits"] += 1
            return httpx.Response(
                200,
                json=[
                    {
                        "sha": "abcdef1234567",
                        "commit": {
                            "message": "Initial commit\nMore details",
                            "author": {"name": "Octocat", "date": "2026-12-24T00:00:00Z"},
                        },
                        "html_url": "https://github.com/octocat/Hello-World/commit/abcdef1",
                    }
                ],
            )
        return httpx.Response(404, json={})

    monkeypatch.setattr("app.routers.github._github_get", fake_github_get)

    try:
        # 1. Member cannot link a repo -> 403
        _as_user("member-2")
        assert (
            client.put("/teams/team-1/github", json={"repo": "octocat/Hello-World"}).status_code
            == 403
        )

        # 2. Leader cannot link missing or private repo
        _as_user("leader-1")
        assert client.put("/teams/team-1/github", json={"repo": "org/missing"}).status_code == 404
        assert client.put("/teams/team-1/github", json={"repo": "org/private-repo"}).status_code == 400

        # 3. Leader links public repo -> 200
        ok = client.put("/teams/team-1/github", json={"repo": "https://github.com/octocat/Hello-World"})
        assert ok.status_code == 200
        assert ok.json()["github_repo"] == "octocat/Hello-World"

        # 4. Member reads commits -> 200, and second call hits 5-min cache
        _as_user("member-2")
        c1 = client.get("/teams/team-1/github/commits")
        c2 = client.get("/teams/team-1/github/commits")
        assert c1.status_code == 200
        assert c2.status_code == 200
        assert c1.json()["items"][0]["sha"] == "abcdef1"
        assert calls["commits"] == 1

        # 5. Outsider cannot read -> 404
        _as_user("outsider-3")
        assert client.get("/teams/team-1/github/commits").status_code == 404

        # 6. Leader unlinks -> 204
        _as_user("leader-1")
        assert client.delete("/teams/team-1/github").status_code == 204
    finally:
        app.dependency_overrides.clear()

