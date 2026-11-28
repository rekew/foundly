# Python Modules
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

# Database Modules
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Project Modules
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemStatus
from app.models.recovery_case import RecoveryCase
from app.models.user import User
from app.schemas.recovery_case import (
    RecoveryCaseCreate,
    RecoveryCaseStatus,
    RecoveryCaseUpdate,
)
from app.services.errors import ConflictError, NotFoundError

# ---------------------------------------------------------------------------
# Status


def case_status(case: RecoveryCase) -> RecoveryCaseStatus:
    """Derive the status from the case's claims (must be loaded)."""
    statuses = {claim.status for claim in case.claims}
    if ClaimStatus.approved in statuses:
        return RecoveryCaseStatus.recovered
    if ClaimStatus.pending in statuses:
        return RecoveryCaseStatus.claimed
    if case.closed_at is not None:
        return RecoveryCaseStatus.closed
    return RecoveryCaseStatus.searching


def active_claim(case: RecoveryCase) -> Optional[Claim]:
    for claim in case.claims:
        if claim.status in (ClaimStatus.approved, ClaimStatus.pending):
            return claim
    return None


# ---------------------------------------------------------------------------
# CRUD

_CASE_OPTIONS = (
    selectinload(RecoveryCase.claims)
    .selectinload(Claim.item)
    .selectinload(Item.finder),
)


async def list_cases(db: AsyncSession, user: User) -> list[RecoveryCase]:
    result = await db.execute(
        select(RecoveryCase)
        .where(RecoveryCase.owner_id == user.id)
        .options(*_CASE_OPTIONS)
        .order_by(RecoveryCase.created_at.desc(), RecoveryCase.id.desc())
    )
    return list(result.scalars().all())


async def get_case(db: AsyncSession, case_id: int, user: User) -> RecoveryCase:
    case = await db.get(RecoveryCase, case_id, options=_CASE_OPTIONS)
    # Reports are private: someone else's case looks like it doesn't exist.
    if case is None or case.owner_id != user.id:
        raise NotFoundError("Lost item report not found")
    return case


async def _reload(db: AsyncSession, case_id: int, user: User) -> RecoveryCase:
    db.expunge_all()
    return await get_case(db, case_id, user)


async def create_case(
    db: AsyncSession, payload: RecoveryCaseCreate, user: User
) -> RecoveryCase:
    case = RecoveryCase(**payload.model_dump(), owner_id=user.id)
    db.add(case)
    await db.commit()
    return await _reload(db, case.id, user)


async def update_case(
    db: AsyncSession, case_id: int, payload: RecoveryCaseUpdate, user: User
) -> RecoveryCase:
    case = await get_case(db, case_id, user)
    status = case_status(case)
    data = payload.model_dump(exclude_unset=True)
    closed = data.pop("closed", None)

    if status == RecoveryCaseStatus.recovered:
        raise ConflictError("This item was already recovered")

    if closed is True and status != RecoveryCaseStatus.closed:
        if status == RecoveryCaseStatus.claimed:
            raise ConflictError("Withdraw your pending claim before closing")
        case.closed_at = datetime.now(timezone.utc)
    elif closed is False:
        case.closed_at = None

    for field, value in data.items():
        if value is not None:
            setattr(case, field, value)
    case.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await _reload(db, case.id, user)


async def delete_case(db: AsyncSession, case_id: int, user: User) -> None:
    case = await get_case(db, case_id, user)
    # Claims stay (the finder may be reviewing them), they just lose the link.
    await db.execute(
        update(Claim)
        .where(Claim.recovery_case_id == case.id)
        .values(recovery_case_id=None)
        .execution_options(synchronize_session=False)
    )
    await db.delete(case)
    await db.commit()


async def get_claimable_case(
    db: AsyncSession, case_id: int, user: User
) -> RecoveryCase:
    """A case the user may file a new claim from (raises otherwise)."""
    case = await get_case(db, case_id, user)
    status = case_status(case)
    if status == RecoveryCaseStatus.claimed:
        raise ConflictError("This report already has a claim waiting for review")
    if status == RecoveryCaseStatus.recovered:
        raise ConflictError("This item was already recovered")
    if status == RecoveryCaseStatus.closed:
        raise ConflictError("Reopen this report before claiming an item")
    return case


# ---------------------------------------------------------------------------
# Matching

MATCH_LIMIT = 10
CANDIDATE_LIMIT = 300
# Items found a day before the reported loss still count (dates are fuzzy).
FOUND_BEFORE_GRACE = timedelta(days=1)

_STOPWORDS = {
    "the", "and", "with", "for", "from", "near", "inside", "has", "have",
    "was", "were", "this", "that", "one", "two", "found", "lost", "left",
    "small", "some", "about", "floor", "next", "kept", "back", "only",
    "there", "are", "its", "into", "onto", "under", "over", "after",
}  # fmt: skip


def _tokens(*texts: str) -> set[str]:
    words: set[str] = set()
    for text in texts:
        words.update(re.findall(r"[a-z0-9]+", text.lower()))
    return {w for w in words if len(w) >= 3 and w not in _STOPWORDS}


def score_match(case: RecoveryCase, item: Item) -> tuple[int, list[str]]:
    """Score 0–100 for how likely `item` is the thing lost in `case`.

    Candidates are already in the same category, so that's the base. Points
    are added for being found soon after the loss, for a matching location,
    and for shared words in the descriptions.
    """
    score = 40
    reasons = ["Same category"]

    days = (item.found_on - case.lost_on).days
    if days <= 2:
        score += 25
        reasons.append(
            "Found the same day" if days <= 0 else f"Found {days} day(s) later"
        )
    elif days <= 7:
        score += 15
        reasons.append(f"Found {days} days later")
    elif days <= 30:
        score += 5
        reasons.append(f"Found {days} days later")

    shared_place = _tokens(case.location) & _tokens(item.location)
    if shared_place:
        score += 20
        reasons.append(f"Found near {item.location}")

    shared_words = (
        _tokens(case.title, case.description) & _tokens(item.title, item.description)
    ) - shared_place
    if shared_words:
        score += min(len(shared_words) * 5, 15)
        reasons.append("Mentions " + ", ".join(sorted(shared_words)[:4]))

    return min(score, 100), reasons


async def find_matches(
    db: AsyncSession, case_id: int, user: User, limit: int = MATCH_LIMIT
) -> list[tuple[Item, int, list[str], bool]]:
    case = await get_case(db, case_id, user)
    result = await db.execute(
        select(Item)
        .where(
            Item.status == ItemStatus.open,
            Item.category == case.category,
            Item.finder_id != user.id,
            Item.found_on >= case.lost_on - FOUND_BEFORE_GRACE,
        )
        .order_by(Item.found_on.asc(), Item.id.asc())
        .limit(CANDIDATE_LIMIT)
    )
    items = list(result.scalars().all())

    claimed_ids = set(
        (
            await db.execute(
                select(Claim.item_id).where(
                    Claim.claimant_id == user.id,
                    Claim.item_id.in_([i.id for i in items]),
                    Claim.status.in_([ClaimStatus.pending, ClaimStatus.approved]),
                )
            )
        )
        .scalars()
        .all()
    )

    scored = []
    for item in items:
        score, reasons = score_match(case, item)
        scored.append((item, score, reasons, item.id in claimed_ids))
    scored.sort(key=lambda m: (-m[1], abs((m[0].found_on - case.lost_on).days)))
    return scored[:limit]
