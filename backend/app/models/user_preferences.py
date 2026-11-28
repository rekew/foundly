# Python Modules
import enum
from datetime import datetime, timezone

# Database Modules
from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column

# Project Modules
from app.database.base import Base

PAGE_SIZES = (12, 24, 48)


class CardDensity(str, enum.Enum):
    comfortable = "comfortable"
    compact = "compact"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserPreferences(Base):
    """Per-user display preferences. One row per user, created on first save."""

    __tablename__ = "user_preferences"
    __table_args__ = (
        CheckConstraint(
            "page_size IN (12, 24, 48)", name="ck_user_preferences_page_size"
        ),
    )

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    page_size: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    card_density: Mapped[CardDensity] = mapped_column(
        Enum(
            CardDensity,
            name="card_density",
            native_enum=False,
            length=16,
            create_constraint=True,
        ),
        nullable=False,
        default=CardDensity.comfortable,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
