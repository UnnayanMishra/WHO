"""make rfp_type nullable

Revision ID: 008_make_rfp_type_nullable
Revises: 007_add_categories
Create Date: 2025-01-17 00:00:00.000001

Purpose:
    Make rfp_type column nullable after data migration to categories
    This allows projects to use category_id instead of rfp_type

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '008_make_rfp_type_nullable'
down_revision = '007_add_categories'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Make rfp_type nullable in projects table"""
    # Make rfp_type nullable
    op.alter_column(
        'projects',
        'rfp_type',
        existing_type=sa.String(50),
        nullable=True
    )


def downgrade() -> None:
    """Make rfp_type NOT NULL again"""
    op.alter_column(
        'projects',
        'rfp_type',
        existing_type=sa.String(50),
        nullable=False
    )
