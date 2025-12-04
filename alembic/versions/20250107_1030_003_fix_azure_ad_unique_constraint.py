"""Fix azure_ad_object_id unique constraint to allow multiple NULLs

Revision ID: 003_fix_azure_ad_unique
Revises: 002_add_user_audit
Create Date: 2025-01-07 10:30:00.000000

Purpose:
    Fix user creation bug where UNIQUE constraint on azure_ad_object_id
    allows only ONE NULL value in SQL Server, preventing creation of
    multiple users without Azure AD integration.

Changes:
    - Drop standard UNIQUE constraint on azure_ad_object_id
    - Create filtered unique index that allows multiple NULLs
    - Enforces uniqueness only when azure_ad_object_id IS NOT NULL

Why:
    SQL Server standard UNIQUE constraints allow only one NULL.
    Filtered unique indexes allow multiple NULLs while enforcing
    uniqueness for non-NULL values.

AI Notes:
    This fixes the 500 error when creating users via API.
    Users without Azure AD SSO can now be created successfully.
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '005_fix_azure_ad_unique'
down_revision = '004_add_user_audit_fields'
branch_labels = None
depends_on = None


def upgrade():
    """
    Upgrade: Fix azure_ad_object_id constraint

    Steps:
    1. Drop existing UNIQUE constraint
    2. Drop existing non-unique index
    3. Create filtered unique index (allows multiple NULLs)
    """
    # Step 1: Drop the UNIQUE constraint
    # This constraint allows only ONE NULL, causing the bug
    op.drop_constraint('uq_users_azure_ad_object_id', 'users', type_='unique')

    # Step 2: Drop the existing non-unique index
    op.drop_index('ix_users_azure_ad_object_id', table_name='users')

    # Step 3: Create filtered unique index
    # This allows multiple NULLs but enforces uniqueness for non-NULL values
    # SQL Server syntax: WHERE clause filters out NULLs
    op.execute("""
        CREATE UNIQUE INDEX ix_users_azure_ad_object_id
        ON users(azure_ad_object_id)
        WHERE azure_ad_object_id IS NOT NULL
    """)


def downgrade():
    """
    Downgrade: Restore original constraint (not recommended)

    Warning: This will fail if multiple users with NULL azure_ad_object_id exist
    """
    # Drop filtered unique index
    op.drop_index('ix_users_azure_ad_object_id', table_name='users')

    # Recreate non-unique index
    op.create_index('ix_users_azure_ad_object_id', 'users', ['azure_ad_object_id'], unique=False)

    # Recreate UNIQUE constraint (will fail if multiple NULLs exist)
    op.create_unique_constraint('uq_users_azure_ad_object_id', 'users', ['azure_ad_object_id'])
