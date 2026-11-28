"""create saved items and user preferences

Revision ID: 0004_create_profile_tables
Revises: 0003_create_recovery_cases
Create Date: 2026-11-28 00:00:00.000000

"""

# Python Modules
from collections.abc import Sequence
from typing import Union

# Database Modules
import sqlalchemy as sa
from alembic import op

revision: str = "0004_create_profile_tables"
down_revision: Union[str, None] = "0003_create_recovery_cases"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "saved_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.Integer(), nullable=False),
        sa.Column("note", sa.String(length=500), server_default="", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["item_id"], ["items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "item_id", name="uq_saved_item"),
    )
    op.create_index(op.f("ix_saved_items_user_id"), "saved_items", ["user_id"])
    op.create_index(op.f("ix_saved_items_item_id"), "saved_items", ["item_id"])

    op.create_table(
        "user_preferences",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("page_size", sa.Integer(), server_default="12", nullable=False),
        sa.Column(
            "card_density",
            sa.Enum(
                "comfortable",
                "compact",
                name="card_density",
                native_enum=False,
                length=16,
                create_constraint=True,
            ),
            server_default="comfortable",
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
        sa.CheckConstraint(
            "page_size IN (12, 24, 48)", name="ck_user_preferences_page_size"
        ),
    )


def downgrade() -> None:
    op.drop_table("user_preferences")
    op.drop_index(op.f("ix_saved_items_item_id"), table_name="saved_items")
    op.drop_index(op.f("ix_saved_items_user_id"), table_name="saved_items")
    op.drop_table("saved_items")
