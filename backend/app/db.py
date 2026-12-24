from typing import Any
import httpx
from fastapi import HTTPException, status

from app.config import get_settings


def _headers(prefer: str | None = None) -> dict[str, str]:
    settings = get_settings()
    settings.validate()
    headers = {
        "apikey": settings.supabase_secret_key,
        "Authorization": f"Bearer {settings.supabase_secret_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def rest_url(table: str) -> str:
    settings = get_settings()
    settings.validate()
    return f"{settings.supabase_url}/rest/v1/{table}"


def db_get(table: str, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
    """Run a GET query against Supabase PostgREST using the backend secret key."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(rest_url(table), headers=_headers(), params=params)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Database query failed ({resp.status_code})",
        )
    return resp.json()


def db_post(
    table: str,
    json_body: dict[str, Any] | list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Run a POST insert against Supabase PostgREST and return created rows."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            rest_url(table),
            headers=_headers(prefer="return=representation"),
            json=json_body,
        )
    if resp.status_code == 409:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Resource already exists",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Database insert failed ({resp.status_code})",
        )
    return resp.json()


def db_patch(
    table: str,
    params: dict[str, str],
    json_body: dict[str, Any],
) -> list[dict[str, Any]]:
    """Run a PATCH update against Supabase PostgREST and return updated rows."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.patch(
            rest_url(table),
            headers=_headers(prefer="return=representation"),
            params=params,
            json=json_body,
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Database update failed ({resp.status_code})",
        )
    return resp.json()


def db_delete(table: str, params: dict[str, str]) -> list[dict[str, Any]]:
    """Run a DELETE query against Supabase PostgREST and return deleted rows."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.delete(
            rest_url(table),
            headers=_headers(prefer="return=representation"),
            params=params,
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Database delete failed ({resp.status_code})",
        )
    return resp.json()


def db_upsert(
    table: str,
    json_body: dict[str, Any],
    on_conflict: str,
) -> list[dict[str, Any]]:
    """Run an UPSERT against Supabase PostgREST and return resulting rows."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            rest_url(table),
            headers=_headers(prefer="resolution=merge-duplicates,return=representation"),
            params={"on_conflict": on_conflict},
            json=json_body,
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Database upsert failed ({resp.status_code})",
        )
    return resp.json()
