# Python Modules
from datetime import date, datetime, timezone
from typing import TYPE_CHECKING, Optional

# Database Modules
from sqlalchemy import Date, DateTime, Enum, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

# Project Modules
from app.database.base import Base
from app.models.item import ItemCategory

if TYPE_CHECKING:
    # Project Modules
    from app.models.claim import Claim
    from app.models.user import User


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RecoveryCase(Base):
    """A user's report of something they lost.

    Its status isn't stored: it's derived from the claims filed from it (see
    `app.services.recovery_cases.case_status`), so it can never disagree with
    what happened to those claims.
    """

    __tablename__ = "recovery_cases"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[ItemCategory] = mapped_column(
        Enum(
            ItemCategory,
            name="recovery_case_category",
            native_enum=False,
            length=32,
            create_constraint=True,
        ),
        nullable=False,
    )
    location: Mapped[str] = mapped_column(String(200), nullable=False)
    lost_on: Mapped[date] = mapped_column(Date, nullable=False)
    closed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    owner: Mapped["User"] = relationship(lazy="raise")
    claims: Mapped[list["Claim"]] = relationship(
        back_populates="recovery_case", lazy="raise"
    )
