"""Everything under /me: data that belongs to the signed-in user only.

Every query here filters by `user.id`, which comes from the auth cookie, never
from the request, so one user can't read or change another user's data.
"""

# Python Modules
from collections import Counter
from datetime import datetime, timezone
from typing import Optional

# Database Modules
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Project Modules
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemStatus
from app.models.saved_item import SavedItem
from app.models.user import User
from app.models.user_preferences import CardDensity, UserPreferences
from app.schemas.profile import (
    PreferencesRead,
    PreferencesUpdate,
    ProfileStats,
    SavedItemWrite,
)
from app.services import recovery_cases as cases_service
from app.services.errors import NotFoundError

DEFAULT_PREFERENCES = PreferencesRead(
    page_size=12, card_density=CardDensity.comfortable, updated_at=None
)


# ---------------------------------------------------------------------------
# Preferences


async def get_preferences(db: AsyncSession, user: User) -> PreferencesRead:
    row = await db.get(UserPreferences, user.id)
    return PreferencesRead.model_validate(row) if row else DEFAULT_PREFERENCES


async def update_preferences(
    db: AsyncSession, user: User, payload: PreferencesUpdate
) -> PreferencesRead:
    row = await db.get(UserPreferences, user.id)
    if row is None:
        row = UserPreferences(
            user_id=user.id,
            page_size=DEFAULT_PREFERENCES.page_size,
            card_density=DEFAULT_PREFERENCES.card_density,
        )
        db.add(row)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(row, field, value)
    row.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return PreferencesRead.model_validate(row)


# ---------------------------------------------------------------------------
# Saved items


async def list_saved_items(db: AsyncSession, user: User) -> list[SavedItem]:
    result = await db.execute(
        select(SavedItem)
        .where(SavedItem.user_id == user.id)
        .options(selectinload(SavedItem.item))
        .order_by(SavedItem.created_at.desc(), SavedItem.id.desc())
    )
    return list(result.scalars().all())


async def _get_saved(db: AsyncSession, user: User, item_id: int) -> Optional[SavedItem]:
    return await db.scalar(
        select(SavedItem)
        .where(SavedItem.user_id == user.id, SavedItem.item_id == item_id)
        .options(selectinload(SavedItem.item))
    )


async def save_item(
    db: AsyncSession, user: User, item_id: int, payload: SavedItemWrite
) -> tuple[SavedItem, bool]:
    """Save an item or update its note. Returns (saved, created)."""
    if await db.get(Item, item_id) is None:
        raise NotFoundError("Item not found")

    saved = await _get_saved(db, user, item_id)
    created = saved is None
    if created:
        saved = SavedItem(user_id=user.id, item_id=item_id, note=payload.note)
        db.add(saved)
    else:
        saved.note = payload.note
    saved.updated_at = datetime.now(timezone.utc)
    await db.commit()

    db.expunge_all()
    return await _get_saved(db, user, item_id), created


async def unsave_item(db: AsyncSession, user: User, item_id: int) -> None:
    saved = await _get_saved(db, user, item_id)
    if saved is None:
        raise NotFoundError("This item is not in your saved items")
    await db.delete(saved)
    await db.commit()


# ---------------------------------------------------------------------------
# Profile


async def get_stats(db: AsyncSession, user: User) -> ProfileStats:
    found = dict(
        (
            await db.execute(
                select(Item.status, func.count())
                .where(Item.finder_id == user.id)
                .group_by(Item.status)
            )
        ).all()
    )
    claims = dict(
        (
            await db.execute(
                select(Claim.status, func.count())
                .where(Claim.claimant_id == user.id)
                .group_by(Claim.status)
            )
        ).all()
    )
    reports = Counter(
        cases_service.case_status(case).value
        for case in await cases_service.list_cases(db, user)
    )
    saved = await db.scalar(
        select(func.count()).select_from(SavedItem).where(SavedItem.user_id == user.id)
    )
    return ProfileStats(
        items_found=sum(found.values()),
        items_returned=found.get(ItemStatus.returned, 0),
        claims_sent=sum(claims.values()),
        claims_pending=claims.get(ClaimStatus.pending, 0),
        claims_approved=claims.get(ClaimStatus.approved, 0),
        reports_searching=reports["searching"],
        reports_claimed=reports["claimed"],
        reports_recovered=reports["recovered"],
        reports_closed=reports["closed"],
        saved_items=saved or 0,
    )
