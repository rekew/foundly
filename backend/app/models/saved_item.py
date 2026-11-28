# Python Modules
from datetime import datetime, timezone
from typing import TYPE_CHECKING

# Database Modules
from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

# Project Modules
from app.database.base import Base

if TYPE_CHECKING:
    # Project Modules
    from app.models.item import Item


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SavedItem(Base):
    """A found item a user bookmarked, with an optional private note."""

    __tablename__ = "saved_items"
    __table_args__ = (UniqueConstraint("user_id", "item_id", name="uq_saved_item"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    item_id: Mapped[int] = mapped_column(
        ForeignKey("items.id", ondelete="CASCADE"), index=True, nullable=False
    )
    note: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    item: Mapped["Item"] = relationship(lazy="raise")
