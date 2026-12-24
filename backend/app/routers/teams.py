import secrets
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.db import db_delete, db_get, db_patch, db_post

router = APIRouter(prefix="/teams", tags=["teams"])

INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_invite_code() -> str:
    """Generate a random 8-character uppercase alphanumeric invite code."""
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(8))


def require_membership(team_id: str, user_id: str) -> dict:
    """Verify user is a member of the team, or raise 404 (hiding existence from outsiders)."""
    rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{user_id}",
            "select": "team_id,user_id,role,joined_at",
        },
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found",
        )
    return rows[0]


def require_leader(team_id: str, user_id: str) -> dict:
    """Verify user is a leader of the team (404 if outsider, 403 if member)."""
    membership = require_membership(team_id, user_id)
    if membership["role"] != "leader":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only team leaders can perform this action",
        )
    return membership


class TeamCreateIn(BaseModel):
    name: str
    description: str = ""

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 60):
            raise ValueError("Team name must be between 1 and 60 characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        return v.strip()


class TeamUpdateIn(BaseModel):
    name: str | None = None
    description: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 60):
            raise ValueError("Team name must be between 1 and 60 characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None


class JoinTeamIn(BaseModel):
    invite_code: str

    @field_validator("invite_code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("Invite code is required")
        return cleaned


class RoleUpdateIn(BaseModel):
    role: Literal["leader", "member"]


@router.get("")
def list_my_teams(user_id: str = Depends(get_current_user_id)):
    """List all teams the signed-in user belongs to, with role and member count."""
    memberships = db_get(
        "team_members",
        params={
            "user_id": f"eq.{user_id}",
            "select": "role,team:teams(id,name,description,invite_code,created_at)",
        },
    )
    if not memberships:
        return []

    team_ids = [m["team"]["id"] for m in memberships if m.get("team")]
    counts_by_team: dict[str, int] = {}
    if team_ids:
        id_list = ",".join(team_ids)
        all_members = db_get(
            "team_members",
            params={"team_id": f"in.({id_list})", "select": "team_id"},
        )
        for row in all_members:
            tid = row["team_id"]
            counts_by_team[tid] = counts_by_team.get(tid, 0) + 1

    result = []
    for m in memberships:
        team = m.get("team")
        if not team:
            continue
        result.append(
            {
                "id": team["id"],
                "name": team["name"],
                "description": team["description"],
                "invite_code": team["invite_code"],
                "created_at": team["created_at"],
                "role": m["role"],
                "member_count": counts_by_team.get(team["id"], 1),
            }
        )
    result.sort(key=lambda t: t["created_at"], reverse=True)
    return result


@router.post("", status_code=status.HTTP_201_CREATED)
def create_team(
    body: TeamCreateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Create a team and automatically add the creator as leader (all-or-nothing)."""
    created_team = None
    for _ in range(5):
        code = generate_invite_code()
        try:
            rows = db_post(
                "teams",
                {
                    "name": body.name,
                    "description": body.description,
                    "invite_code": code,
                    "created_by": user_id,
                },
            )
            created_team = rows[0]
            break
        except HTTPException as exc:
            if exc.status_code == status.HTTP_409_CONFLICT:
                continue
            raise

    if not created_team:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not generate a unique invite code",
        )

    try:
        db_post(
            "team_members",
            {
                "team_id": created_team["id"],
                "user_id": user_id,
                "role": "leader",
            },
        )
    except Exception as exc:
        # Compensating rollback so no team is ever left without a leader
        try:
            db_delete("teams", {"id": f"eq.{created_team['id']}"})
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to initialize team leadership",
        ) from exc

    return {
        "id": created_team["id"],
        "name": created_team["name"],
        "description": created_team["description"],
        "invite_code": created_team["invite_code"],
        "created_at": created_team["created_at"],
        "role": "leader",
        "member_count": 1,
    }


@router.post("/join")
def join_team(
    body: JoinTeamIn,
    user_id: str = Depends(get_current_user_id),
):
    """Join an existing team using an 8-character invite code."""
    teams = db_get(
        "teams",
        params={
            "invite_code": f"eq.{body.invite_code}",
            "select": "id,name,description,invite_code,created_at",
        },
    )
    if not teams:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid invite code. Please check the code and try again.",
        )

    team = teams[0]
    existing = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team['id']}",
            "user_id": f"eq.{user_id}",
            "select": "role",
        },
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a member of this team.",
        )

    db_post(
        "team_members",
        {
            "team_id": team["id"],
            "user_id": user_id,
            "role": "member",
        },
    )

    members = db_get(
        "team_members",
        params={"team_id": f"eq.{team['id']}", "select": "user_id"},
    )
    return {
        "id": team["id"],
        "name": team["name"],
        "description": team["description"],
        "invite_code": team["invite_code"],
        "github_repo": team.get("github_repo"),
        "created_at": team["created_at"],
        "role": "member",
        "member_count": len(members),
    }


@router.get("/{team_id}")
def get_team_detail(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Return team details, invite code, and member list (members only)."""
    membership = require_membership(team_id, user_id)
    teams = db_get(
        "teams",
        params={
            "id": f"eq.{team_id}",
            "select": "id,name,description,invite_code,github_repo,created_by,created_at",
        },
    )
    if not teams:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found",
        )

    member_rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "select": "user_id,role,joined_at,profile:profiles(id,name)",
            "order": "joined_at.asc",
        },
    )

    members = []
    for row in member_rows:
        profile = row.get("profile") or {}
        members.append(
            {
                "user_id": row["user_id"],
                "name": profile.get("name", "Student"),
                "role": row["role"],
                "joined_at": row["joined_at"],
            }
        )

    team = teams[0]
    return {
        "id": team["id"],
        "name": team["name"],
        "description": team["description"],
        "invite_code": team["invite_code"],
        "github_repo": team.get("github_repo"),
        "created_at": team["created_at"],
        "my_role": membership["role"],
        "members": members,
    }


@router.patch("/{team_id}")
def update_team(
    team_id: str,
    body: TeamUpdateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Edit team name or description (leaders only)."""
    require_leader(team_id, user_id)
    updates = {}
    if body.name is not None:
        updates["name"] = body.name
    if body.description is not None:
        updates["description"] = body.description

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No fields provided to update",
        )

    rows = db_patch(
        "teams",
        params={
            "id": f"eq.{team_id}",
            "select": "id,name,description,invite_code,created_at",
        },
        json_body=updates,
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found",
        )
    return rows[0]


# Defined BEFORE /members/{target_user_id} per Section 5
@router.delete("/{team_id}/members/me", status_code=status.HTTP_204_NO_CONTENT)
def leave_team(
    team_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Leave a team. The last leader cannot leave until another leader exists."""
    membership = require_membership(team_id, user_id)
    if membership["role"] == "leader":
        leaders = db_get(
            "team_members",
            params={
                "team_id": f"eq.{team_id}",
                "role": "eq.leader",
                "select": "user_id",
            },
        )
        if len(leaders) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You are the last leader. Promote another member to leader before leaving.",
            )

    db_delete(
        "team_members",
        params={"team_id": f"eq.{team_id}", "user_id": f"eq.{user_id}"},
    )
    return None


@router.patch("/{team_id}/members/{target_user_id}")
def update_member_role(
    team_id: str,
    target_user_id: str,
    body: RoleUpdateIn,
    user_id: str = Depends(get_current_user_id),
):
    """Promote or demote a team member (leaders only; cannot demote last leader)."""
    require_leader(team_id, user_id)

    target_rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{target_user_id}",
            "select": "user_id,role",
        },
    )
    if not target_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found in this team",
        )

    if target_rows[0]["role"] == "leader" and body.role == "member":
        leaders = db_get(
            "team_members",
            params={
                "team_id": f"eq.{team_id}",
                "role": "eq.leader",
                "select": "user_id",
            },
        )
        if len(leaders) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote the last leader. Promote another member first.",
            )

    updated = db_patch(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{target_user_id}",
            "select": "team_id,user_id,role,joined_at",
        },
        json_body={"role": body.role},
    )
    return updated[0]


@router.delete(
    "/{team_id}/members/{target_user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_member(
    team_id: str,
    target_user_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Remove a member from the team (leaders only; cannot remove last leader)."""
    require_leader(team_id, user_id)

    target_rows = db_get(
        "team_members",
        params={
            "team_id": f"eq.{team_id}",
            "user_id": f"eq.{target_user_id}",
            "select": "user_id,role",
        },
    )
    if not target_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found in this team",
        )

    if target_rows[0]["role"] == "leader":
        leaders = db_get(
            "team_members",
            params={
                "team_id": f"eq.{team_id}",
                "role": "eq.leader",
                "select": "user_id",
            },
        )
        if len(leaders) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove the last leader.",
            )

    db_delete(
        "team_members",
        params={"team_id": f"eq.{team_id}", "user_id": f"eq.{target_user_id}"},
    )
    return None

