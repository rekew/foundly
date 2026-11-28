# Python Modules
from typing import Annotated, Optional

# FastAPI Modules
from fastapi import APIRouter, Depends, Query, status

# Database Modules
from sqlalchemy.ext.asyncio import AsyncSession

# Project Modules
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.models.claim import Claim, ClaimStatus
from app.models.recovery_case import RecoveryCase
from app.models.user import User
from app.schemas.claim import ClaimCreate, ClaimRead
from app.schemas.item import ItemRead
from app.schemas.recovery_case import (
    CaseClaimCreate,
    CaseClaimRead,
    CaseMatch,
    RecoveryCaseCreate,
    RecoveryCaseRead,
    RecoveryCaseUpdate,
)
from app.services import claims as claims_service
from app.services import recovery_cases as cases_service

router = APIRouter(prefix="/recovery-cases", tags=["recovery cases"])

DbSession = Annotated[AsyncSession, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


def to_case_claim(claim: Claim) -> CaseClaimRead:
    approved = claim.status == ClaimStatus.approved
    return CaseClaimRead(
        id=claim.id,
        status=claim.status,
        message=claim.message,
        created_at=claim.created_at,
        item=ItemRead.model_validate(claim.item),
        finder_email=claim.item.finder.email if approved else None,
    )


def to_case(case: RecoveryCase) -> RecoveryCaseRead:
    active: Optional[Claim] = cases_service.active_claim(case)
    claims = sorted(case.claims, key=lambda c: (c.created_at, c.id), reverse=True)
    return RecoveryCaseRead(
        id=case.id,
        title=case.title,
        description=case.description,
        category=case.category,
        location=case.location,
        lost_on=case.lost_on,
        status=cases_service.case_status(case),
        closed_at=case.closed_at,
        created_at=case.created_at,
        updated_at=case.updated_at,
        active_claim=to_case_claim(active) if active else None,
        claims=[to_case_claim(c) for c in claims],
    )


@router.get("", response_model=list[RecoveryCaseRead])
async def list_cases(
    db: DbSession, current_user: CurrentUser
) -> list[RecoveryCaseRead]:
    return [to_case(c) for c in await cases_service.list_cases(db, current_user)]


@router.post("", response_model=RecoveryCaseRead, status_code=status.HTTP_201_CREATED)
async def create_case(
    payload: RecoveryCaseCreate, db: DbSession, current_user: CurrentUser
) -> RecoveryCaseRead:
    return to_case(await cases_service.create_case(db, payload, current_user))


@router.get("/{case_id}", response_model=RecoveryCaseRead)
async def get_case(
    case_id: int, db: DbSession, current_user: CurrentUser
) -> RecoveryCaseRead:
    return to_case(await cases_service.get_case(db, case_id, current_user))


@router.patch("/{case_id}", response_model=RecoveryCaseRead)
async def update_case(
    case_id: int,
    payload: RecoveryCaseUpdate,
    db: DbSession,
    current_user: CurrentUser,
) -> RecoveryCaseRead:
    return to_case(await cases_service.update_case(db, case_id, payload, current_user))


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_case(case_id: int, db: DbSession, current_user: CurrentUser) -> None:
    await cases_service.delete_case(db, case_id, current_user)


@router.get("/{case_id}/matches", response_model=list[CaseMatch])
async def list_matches(
    case_id: int,
    db: DbSession,
    current_user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=50)] = cases_service.MATCH_LIMIT,
) -> list[CaseMatch]:
    matches = await cases_service.find_matches(db, case_id, current_user, limit)
    return [
        CaseMatch(
            item=ItemRead.model_validate(item),
            score=score,
            reasons=reasons,
            already_claimed=claimed,
        )
        for item, score, reasons, claimed in matches
    ]


@router.post(
    "/{case_id}/claims", response_model=ClaimRead, status_code=status.HTTP_201_CREATED
)
async def claim_from_case(
    case_id: int,
    payload: CaseClaimCreate,
    db: DbSession,
    current_user: CurrentUser,
) -> Claim:
    """File a claim for a found item on behalf of this lost-item report."""
    return await claims_service.create_claim(
        db,
        payload.item_id,
        ClaimCreate(message=payload.message, recovery_case_id=case_id),
        current_user,
    )
