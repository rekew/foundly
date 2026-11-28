# Python Modules
import enum
from datetime import date, datetime
from typing import Optional

# Validation Modules
from pydantic import BaseModel, ConfigDict, Field, field_validator

# Project Modules
from app.models.claim import ClaimStatus
from app.models.item import ItemCategory
from app.schemas.item import ItemRead


class RecoveryCaseStatus(str, enum.Enum):
    """Derived from the case's claims and `closed_at`, never stored."""

    searching = "searching"  # no active claim yet
    claimed = "claimed"  # a claim from this case is waiting for the finder
    recovered = "recovered"  # a claim from this case was approved
    closed = "closed"  # the owner stopped looking


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


def _not_in_future(value: Optional[date]) -> Optional[date]:
    if value is not None and value > date.today():
        raise ValueError("lost_on cannot be in the future")
    return value


class RecoveryCaseCreate(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=2000)
    category: ItemCategory
    location: str = Field(min_length=2, max_length=200)
    lost_on: date

    _strip_text = field_validator("title", "description", "location", mode="before")(
        _strip
    )
    _check_date = field_validator("lost_on")(_not_in_future)


class RecoveryCaseUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=120)
    description: Optional[str] = Field(default=None, min_length=10, max_length=2000)
    category: Optional[ItemCategory] = None
    location: Optional[str] = Field(default=None, min_length=2, max_length=200)
    lost_on: Optional[date] = None
    closed: Optional[bool] = None

    _strip_text = field_validator("title", "description", "location", mode="before")(
        _strip
    )
    _check_date = field_validator("lost_on")(_not_in_future)


class CaseClaimRead(BaseModel):
    """A claim filed from a case, with the item it targets."""

    id: int
    status: ClaimStatus
    message: str
    created_at: datetime
    item: ItemRead
    finder_email: Optional[str] = None  # shared once approved


class RecoveryCaseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    category: ItemCategory
    location: str
    lost_on: date
    status: RecoveryCaseStatus
    closed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    active_claim: Optional[CaseClaimRead] = None
    claims: list[CaseClaimRead] = []


class CaseClaimCreate(BaseModel):
    item_id: int
    message: str = Field(min_length=10, max_length=2000)

    _strip_message = field_validator("message", mode="before")(_strip)


class CaseMatch(BaseModel):
    item: ItemRead
    score: int = Field(ge=0, le=100)
    reasons: list[str]
    already_claimed: bool


class RecoveryCaseSummary(BaseModel):
    """What a finder sees about the owner's report attached to a claim."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    location: str
    lost_on: date
