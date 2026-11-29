# Python Modules
from typing import Annotated, Optional

# FastAPI Modules
from fastapi import APIRouter, Depends, Response, status

# Database Modules
from sqlalchemy.ext.asyncio import AsyncSession

# Project Modules
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.models.saved_item import SavedItem
from app.models.user import User
from app.schemas.profile import (
    DashboardRead,
    PreferencesRead,
    PreferencesUpdate,
    ProfileRead,
    SavedItemRead,
    SavedItemWrite,
)
from app.services import profile as profile_service

# Every route here acts on the signed-in user; there is no user id to swap.
router = APIRouter(prefix="/me", tags=["profile"])

DbSession = Annotated[AsyncSession, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("/profile", response_model=ProfileRead)
async def get_profile(db: DbSession, current_user: CurrentUser) -> ProfileRead:
    return ProfileRead(
        id=current_user.id,
        email=current_user.email,
        member_since=current_user.created_at,
        stats=await profile_service.get_stats(db, current_user),
    )


@router.get("/dashboard", response_model=DashboardRead)
async def get_dashboard(db: DbSession, current_user: CurrentUser) -> DashboardRead:
    return await profile_service.get_dashboard(db, current_user)


@router.get("/preferences", response_model=PreferencesRead)
async def get_preferences(db: DbSession, current_user: CurrentUser) -> PreferencesRead:
    return await profile_service.get_preferences(db, current_user)


@router.patch("/preferences", response_model=PreferencesRead)
async def update_preferences(
    payload: PreferencesUpdate, db: DbSession, current_user: CurrentUser
) -> PreferencesRead:
    return await profile_service.update_preferences(db, current_user, payload)


@router.get("/saved-items", response_model=list[SavedItemRead])
async def list_saved_items(db: DbSession, current_user: CurrentUser) -> list[SavedItem]:
    return await profile_service.list_saved_items(db, current_user)


@router.put("/saved-items/{item_id}", response_model=SavedItemRead)
async def save_item(
    item_id: int,
    response: Response,
    db: DbSession,
    current_user: CurrentUser,
    payload: Optional[SavedItemWrite] = None,
) -> SavedItem:
    """Save an item, or update the note of an item you already saved."""
    saved, created = await profile_service.save_item(
        db, current_user, item_id, payload or SavedItemWrite()
    )
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return saved


@router.delete("/saved-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unsave_item(item_id: int, db: DbSession, current_user: CurrentUser) -> None:
    await profile_service.unsave_item(db, current_user, item_id)
