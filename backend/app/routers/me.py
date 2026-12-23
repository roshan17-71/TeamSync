from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator

from app.auth import get_current_user_id
from app.db import db_get, db_patch

router = APIRouter(prefix="/me", tags=["me"])


class ProfileOut(BaseModel):
    id: str
    name: str
    created_at: str


class UpdateProfileIn(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not (1 <= len(cleaned) <= 60):
            raise ValueError("Name must be between 1 and 60 characters")
        return cleaned


@router.get("", response_model=ProfileOut)
def get_me(user_id: str = Depends(get_current_user_id)):
    """Return the signed-in user's profile."""
    rows = db_get("profiles", params={"id": f"eq.{user_id}", "select": "id,name,created_at"})
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found",
        )
    return rows[0]


@router.patch("", response_model=ProfileOut)
def update_me(
    body: UpdateProfileIn,
    user_id: str = Depends(get_current_user_id),
):
    """Update the signed-in user's display name."""
    rows = db_patch(
        "profiles",
        params={"id": f"eq.{user_id}", "select": "id,name,created_at"},
        json_body={"name": body.name},
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found",
        )
    return rows[0]

