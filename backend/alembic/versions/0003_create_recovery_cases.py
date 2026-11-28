"""create recovery cases and link claims to them

Revision ID: 0003_create_recovery_cases
Revises: 0002_create_items_and_claims
Create Date: 2026-11-28 00:00:00.000000

"""

# Python Modules
from collections.abc import Sequence
from typing import Union

# Database Modules
import sqlalchemy as sa
from alembic import op

revision: str = "0003_create_recovery_cases"
down_revision: Union[str, None] = "0002_create_items_and_claims"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ITEM_CATEGORIES = (
    "electronics",
    "wallets",
    "keys",
    "bags",
    "clothing",
    "documents",
    "jewelry",
    "other",
)


def upgrade() -> None:
    op.create_table(
        "recovery_cases",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "category",
            sa.Enum(
                *ITEM_CATEGORIES,
                name="recovery_case_category",
                native_enum=False,
                length=32,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("location", sa.String(length=200), nullable=False),
        sa.Column("lost_on", sa.Date(), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_recovery_cases_owner_id"), "recovery_cases", ["owner_id"])

    op.add_column("claims", sa.Column("recovery_case_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_claims_recovery_case_id_recovery_cases",
        "claims",
        "recovery_cases",
        ["recovery_case_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(op.f("ix_claims_recovery_case_id"), "claims", ["recovery_case_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_claims_recovery_case_id"), table_name="claims")
    op.drop_constraint(
        "fk_claims_recovery_case_id_recovery_cases", "claims", type_="foreignkey"
    )
    op.drop_column("claims", "recovery_case_id")
    op.drop_index(op.f("ix_recovery_cases_owner_id"), table_name="recovery_cases")
    op.drop_table("recovery_cases")
