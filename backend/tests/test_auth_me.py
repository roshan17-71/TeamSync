from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_me_requires_auth():
    res = client.get("/me")
    assert res.status_code == 401


def test_me_rejects_invalid_token(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")

    res = client.get("/me", headers={"Authorization": "Bearer not-a-real-jwt"})
    assert res.status_code == 401


def test_get_and_patch_me_with_valid_user(monkeypatch):
    app.dependency_overrides[get_current_user_id] = lambda: "user-123"
    try:
        monkeypatch.setattr(
            "app.routers.me.db_get",
            lambda table, params=None: [
                {
                    "id": "user-123",
                    "name": "Aarav",
                    "created_at": "2026-12-23T00:00:00Z",
                }
            ],
        )
        res = client.get("/me")
        assert res.status_code == 200
        assert res.json()["name"] == "Aarav"

        # Blank name should fail validation (422)
        bad = client.patch("/me", json={"name": "   "})
        assert bad.status_code == 422

        monkeypatch.setattr(
            "app.routers.me.db_patch",
            lambda table, params, json_body: [
                {
                    "id": "user-123",
                    "name": json_body["name"],
                    "created_at": "2026-12-23T00:00:00Z",
                }
            ],
        )
        ok = client.patch("/me", json={"name": "Aarav Sharma"})
        assert ok.status_code == 200
        assert ok.json()["name"] == "Aarav Sharma"
    finally:
        app.dependency_overrides.clear()

