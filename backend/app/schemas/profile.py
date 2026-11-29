# Python Modules
from datetime import datetime
from typing import Literal, Optional

# Validation Modules
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

# Project Modules
from app.models.claim import ClaimStatus
from app.models.item import ItemCategory
from app.models.user_preferences import CardDensity
from app.schemas.item import ItemRead

PageSize = Literal[12, 24, 48]


class PreferencesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    page_size: PageSize
    card_density: CardDensity
    updated_at: Optional[datetime] = None  # None until first saved


class PreferencesUpdate(BaseModel):
    page_size: Optional[PageSize] = None
    card_density: Optional[CardDensity] = None


class SavedItemWrite(BaseModel):
    note: str = Field(default="", max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def strip_note(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class SavedItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    item: ItemRead
    note: str
    created_at: datetime
    updated_at: datetime


class ProfileStats(BaseModel):
    items_found: int
    items_returned: int
    claims_sent: int
    claims_pending: int
    claims_approved: int
    reports_searching: int
    reports_claimed: int
    reports_recovered: int
    reports_closed: int
    saved_items: int


class ProfileRead(BaseModel):
    id: int
    email: EmailStr
    member_since: datetime
    stats: ProfileStats


class DashboardStats(BaseModel):
    items_found: int
    items_open: int
    items_returned: int
    # Share of found items returned to their owner; None before the first item.
    return_rate: Optional[float]
    claims_to_review: int  # pending claims on items I found
    claims_sent: int
    claims_pending: int
    claims_approved: int
    active_reports: int  # lost item reports still searching or claimed


class CategoryBreakdown(BaseModel):
    category: ItemCategory
    open: int
    returned: int
    total: int


class MonthBreakdown(BaseModel):
    month: str  # YYYY-MM
    count: int


class ClaimStatusBreakdown(BaseModel):
    status: ClaimStatus
    count: int


class ReviewItem(BaseModel):
    item_id: int
    title: str
    pending_claims: int
    oldest_claim_at: datetime


class DashboardRead(BaseModel):
    stats: DashboardStats
    found_by_category: list[CategoryBreakdown]  # categories with items, largest first
    found_by_month: list[MonthBreakdown]  # last 6 months, oldest first, zeros kept
    my_claims_by_status: list[ClaimStatusBreakdown]  # every status, zeros kept
    to_review: list[ReviewItem]  # items with pending claims, oldest claim first
