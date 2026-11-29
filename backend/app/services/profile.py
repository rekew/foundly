"""Everything under /me: data that belongs to the signed-in user only.

Every query here filters by `user.id`, which comes from the auth cookie, never
from the request, so one user can't read or change another user's data.
"""

# Python Modules
from collections import Counter
from datetime import date, datetime, timezone
from typing import Optional

# Database Modules
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Project Modules
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemCategory, ItemStatus
from app.models.saved_item import SavedItem
from app.models.user import User
from app.models.user_preferences import CardDensity, UserPreferences
from app.schemas.profile import (
    CategoryBreakdown,
    ClaimStatusBreakdown,
    DashboardRead,
    DashboardStats,
    MonthBreakdown,
    PreferencesRead,
    PreferencesUpdate,
    ProfileStats,
    ReviewItem,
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


# ---------------------------------------------------------------------------
# Dashboard

DASHBOARD_MONTHS = 6
ACTIVE_REPORT_STATUSES = ("searching", "claimed")


def _last_months(today: date, count: int) -> list[str]:
    """The `count` calendar months up to and including today's, oldest first."""
    months = []
    year, month = today.year, today.month
    for _ in range(count):
        months.append(f"{year:04d}-{month:02d}")
        year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    return months[::-1]


async def get_dashboard(
    db: AsyncSession, user: User, today: Optional[date] = None
) -> DashboardRead:
    today = today or datetime.now(timezone.utc).date()

    found = (
        await db.execute(
            select(Item.category, Item.status, Item.found_on).where(
                Item.finder_id == user.id
            )
        )
    ).all()
    by_category: dict[ItemCategory, Counter] = {}
    for category, item_status, _ in found:
        by_category.setdefault(category, Counter())[item_status] += 1
    found_by_category = sorted(
        (
            CategoryBreakdown(
                category=category,
                open=counts[ItemStatus.open],
                returned=counts[ItemStatus.returned],
                total=sum(counts.values()),
            )
            for category, counts in by_category.items()
        ),
        key=lambda row: (-row.total, row.category.value),
    )

    months = _last_months(today, DASHBOARD_MONTHS)
    per_month = Counter(found_on.strftime("%Y-%m") for *_, found_on in found)
    found_by_month = [MonthBreakdown(month=m, count=per_month[m]) for m in months]

    my_claims = Counter(
        dict(
            (
                await db.execute(
                    select(Claim.status, func.count())
                    .where(Claim.claimant_id == user.id)
                    .group_by(Claim.status)
                )
            ).all()
        )
    )

    review_rows = (
        await db.execute(
            select(Item.id, Item.title, func.count(), func.min(Claim.created_at))
            .join(Claim, Claim.item_id == Item.id)
            .where(Item.finder_id == user.id, Claim.status == ClaimStatus.pending)
            .group_by(Item.id, Item.title)
            .order_by(func.min(Claim.created_at), Item.id)
        )
    ).all()
    to_review = [
        ReviewItem(
            item_id=item_id, title=title, pending_claims=count, oldest_claim_at=oldest
        )
        for item_id, title, count, oldest in review_rows
    ]

    reports = Counter(
        cases_service.case_status(case).value
        for case in await cases_service.list_cases(db, user)
    )

    items_found = len(found)
    items_returned = sum(row.returned for row in found_by_category)
    return DashboardRead(
        stats=DashboardStats(
            items_found=items_found,
            items_open=items_found - items_returned,
            items_returned=items_returned,
            return_rate=items_returned / items_found if items_found else None,
            claims_to_review=sum(row.pending_claims for row in to_review),
            claims_sent=sum(my_claims.values()),
            claims_pending=my_claims[ClaimStatus.pending],
            claims_approved=my_claims[ClaimStatus.approved],
            active_reports=sum(reports[s] for s in ACTIVE_REPORT_STATUSES),
        ),
        found_by_category=found_by_category,
        found_by_month=found_by_month,
        my_claims_by_status=[
            ClaimStatusBreakdown(status=s, count=my_claims[s]) for s in ClaimStatus
        ],
        to_review=to_review,
    )
