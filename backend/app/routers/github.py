import base64
import re
import time
from typing import Any, Literal
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.config import get_settings
from app.db import db_get, db_patch
from app.routers.teams import require_leader, require_membership

router = APIRouter(prefix="/teams/{team_id}/github", tags=["github"])

REPO_PATTERN = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
CACHE_TTL_SECONDS = 300  # 5 minutes
MAX_TEXT_BYTES = 100 * 1024  # 100 KB

_cache: dict[tuple[str, str, str], tuple[float, Any]] = {}

GitHubSection = Literal["overview", "files", "commits", "pulls", "issues"]


class LinkRepoIn(BaseModel):
    repo: str

    @field_validator("repo")
    @classmethod
    def validate_repo(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned.startswith("https://github.com/"):
            cleaned = cleaned.removeprefix("https://github.com/").strip("/")
        if cleaned.endswith(".git"):
            cleaned = cleaned[:-4]
        if not REPO_PATTERN.match(cleaned):
            raise ValueError("Repository must be in owner/name format (e.g. facebook/react)")
        return cleaned


def _github_headers() -> dict[str, str]:
    settings = get_settings()
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "TeamSync-App",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"
    return headers


def _github_get(path: str, params: dict[str, str] | None = None) -> httpx.Response:
    url = f"https://api.github.com{path}"
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(url, headers=_github_headers(), params=params)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach GitHub API. Please try again.",
        ) from exc

    if resp.status_code in (403, 429) and resp.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="GitHub API rate limit reached. Please wait a few minutes and try again.",
        )
    return resp


def _cache_get(repo: str, section: str, path: str = "") -> Any | None:
    entry = _cache.get((repo, section, path))
    if not entry:
        return None
    expires_at, data = entry
    if time.monotonic() > expires_at:
        _cache.pop((repo, section, path), None)
        return None
    return data


def _cache_set(repo: str, section: str, path: str, data: Any) -> Any:
    _cache[(repo, section, path)] = (time.monotonic() + CACHE_TTL_SECONDS, data)
    return data


def _get_linked_repo(team_id: str) -> str:
    rows = db_get(
        "teams",
        params={"id": f"eq.{team_id}", "select": "id,github_repo"},
    )
    if not rows or not rows[0].get("github_repo"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No GitHub repository is linked to this team.",
        )
    return rows[0]["github_repo"]


def _decode_base64_text(content_b64: str) -> str | None:
    try:
        raw = base64.b64decode(content_b64)
        if b"\x00" in raw:
            return None  # binary file
        return raw.decode("utf-8")
    except Exception:
        return None


@router.put("")
def link_github_repo(
    team_id: str,
    body: LinkRepoIn,
    user_id: str = Depends(get_current_user_id),
):
    """Link a public GitHub repository (owner/name) to the team (leader only)."""
    require_leader(team_id, user_id)

    resp = _github_get(f"/repos/{body.repo}")
    if resp.status_code == 404:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Repository not found or it is private. Only public repositories can be linked.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"GitHub returned an error ({resp.status_code}).",
        )

    repo_data = resp.json()
    if repo_data.get("private", True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Private repositories are not supported. Please link a public repository.",
        )

    canonical_name = repo_data.get("full_name", body.repo)
    db_patch(
        "teams",
        params={"id": f"eq.{team_id}"},
        json_body={"github_repo": canonical_name},
    )
    return {"github_repo": canonical_name}


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def unlink_github_repo(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Unlink the GitHub repository from the team (leader only)."""
    require_leader(team_id, user_id)
    db_patch(
        "teams",
        params={"id": f"eq.{team_id}"},
        json_body={"github_repo": None},
    )
    return None


@router.get("/{section}")
def get_github_section(
    team_id: str,
    section: GitHubSection,
    path: str = Query(default=""),
    user_id: str = Depends(get_current_user_id),
):
    """Fetch public GitHub repo data (cached 5 min, team members only)."""
    require_membership(team_id, user_id)
    repo = _get_linked_repo(team_id)
    clean_path = path.strip("/")

    cached = _cache_get(repo, section, clean_path)
    if cached is not None:
        return cached

    if section == "overview":
        repo_resp = _github_get(f"/repos/{repo}")
        if repo_resp.status_code == 404:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Linked repository is no longer available or is private.",
            )
        if repo_resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to fetch repository info.")
        r = repo_resp.json()

        readme_text = ""
        readme_resp = _github_get(f"/repos/{repo}/readme")
        if readme_resp.status_code == 200:
            decoded = _decode_base64_text(readme_resp.json().get("content", ""))
            if decoded is not None:
                readme_text = decoded

        return _cache_set(
            repo,
            section,
            clean_path,
            {
                "repo": r.get("full_name", repo),
                "description": r.get("description") or "",
                "stars": r.get("stargazers_count", 0),
                "forks": r.get("forks_count", 0),
                "default_branch": r.get("default_branch", "main"),
                "html_url": r.get("html_url", f"https://github.com/{repo}"),
                "readme": readme_text,
            },
        )

    if section == "files":
        endpoint = f"/repos/{repo}/contents/{clean_path}" if clean_path else f"/repos/{repo}/contents"
        resp = _github_get(endpoint)
        if resp.status_code == 404:
            raise HTTPException(status_code=404, detail="Path not found in repository.")
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to fetch repository contents.")
        data = resp.json()

        if isinstance(data, list):
            items = [
                {
                    "name": item["name"],
                    "path": item["path"],
                    "type": item["type"],  # "dir" or "file"
                    "size": item.get("size", 0),
                    "html_url": item.get("html_url", ""),
                }
                for item in data
            ]
            items.sort(key=lambda i: (0 if i["type"] == "dir" else 1, i["name"].lower()))
            return _cache_set(repo, section, clean_path, {"kind": "dir", "path": clean_path, "items": items})

        # Single file
        size = data.get("size", 0)
        html_url = data.get("html_url", f"https://github.com/{repo}/blob/main/{clean_path}")
        content_text: str | None = None
        is_binary_or_large = size > MAX_TEXT_BYTES
        if not is_binary_or_large and data.get("encoding") == "base64":
            content_text = _decode_base64_text(data.get("content", ""))
            if content_text is None:
                is_binary_or_large = True

        return _cache_set(
            repo,
            section,
            clean_path,
            {
                "kind": "file",
                "name": data.get("name", clean_path),
                "path": data.get("path", clean_path),
                "size": size,
                "html_url": html_url,
                "is_binary_or_large": is_binary_or_large,
                "content": content_text,
            },
        )

    if section == "commits":
        resp = _github_get(f"/repos/{repo}/commits", params={"per_page": "20"})
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to fetch commits.")
        commits = [
            {
                "sha": c["sha"][:7],
                "message": (c.get("commit", {}).get("message") or "").splitlines()[0],
                "author": c.get("commit", {}).get("author", {}).get("name", "Unknown"),
                "date": c.get("commit", {}).get("author", {}).get("date", ""),
                "html_url": c.get("html_url", ""),
            }
            for c in resp.json()
        ]
        return _cache_set(repo, section, clean_path, {"items": commits})

    if section == "pulls":
        resp = _github_get(f"/repos/{repo}/pulls", params={"state": "open", "per_page": "20"})
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to fetch pull requests.")
        pulls = [
            {
                "number": p["number"],
                "title": p["title"],
                "author": (p.get("user") or {}).get("login", "Unknown"),
                "state": p["state"],
                "created_at": p["created_at"],
                "html_url": p.get("html_url", ""),
            }
            for p in resp.json()
        ]
        return _cache_set(repo, section, clean_path, {"items": pulls})

    # issues (GitHub /issues includes PRs; filter out pull_request entries)
    resp = _github_get(f"/repos/{repo}/issues", params={"state": "open", "per_page": "30"})
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail="Failed to fetch issues.")
    issues = [
        {
            "number": i["number"],
            "title": i["title"],
            "author": (i.get("user") or {}).get("login", "Unknown"),
            "state": i["state"],
            "created_at": i["created_at"],
            "html_url": i.get("html_url", ""),
        }
        for i in resp.json()
        if "pull_request" not in i
    ]
    return _cache_set(repo, section, clean_path, {"items": issues})

