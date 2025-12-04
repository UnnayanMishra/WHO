"""add_user_audit_and_activation_fields

Revision ID: 20250107_0900_002
Revises: 20250105_1800_001
Create Date: 2025-01-07 09:00:00.000000

Description:
    Add audit tracking and email activation fields to users table:
    - created_by: Track who created the user
    - updated_by: Track who last modified the user
    - deleted_at: Soft delete timestamp
    - activation_token: Email activation token
    - activation_token_expires: Token expiration
    - is_email_verified: Email verification status

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mssql

# revision identifiers, used by Alembic.
revision = '004_add_user_audit_fields'
down_revision = '003_add_rfp_documents'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add audit and activation fields to users table"""

    # Add created_by column (nullable, foreign key to users)
    op.add_column('users', sa.Column(
        'created_by',
        mssql.UNIQUEIDENTIFIER(),
        nullable=True,
        comment='User who created this record'
    ))

    # Add updated_by column (nullable, foreign key to users)
    op.add_column('users', sa.Column(
        'updated_by',
        mssql.UNIQUEIDENTIFIER(),
        nullable=True,
        comment='User who last updated this record'
    ))

    # Add deleted_at column for soft delete
    op.add_column('users', sa.Column(
        'deleted_at',
        sa.DateTime(),
        nullable=True,
        comment='Timestamp when user was soft-deleted (NULL = not deleted)'
    ))

    # Add activation_token column
    op.add_column('users', sa.Column(
        'activation_token',
        sa.String(length=255),
        nullable=True,
        comment='Secure token for email activation link'
    ))

    # Add activation_token_expires column
    op.add_column('users', sa.Column(
        'activation_token_expires',
        sa.DateTime(),
        nullable=True,
        comment='Expiration timestamp for activation token'
    ))

    # Add is_email_verified column
    op.add_column('users', sa.Column(
        'is_email_verified',
        sa.Boolean(),
        nullable=False,
        server_default='0',
        comment='Whether user has verified their email address'
    ))

    # Create indexes for performance
    op.create_index('ix_users_created_by', 'users', ['created_by'], unique=False)
    op.create_index('ix_users_updated_by', 'users', ['updated_by'], unique=False)
    op.create_index('ix_users_deleted_at', 'users', ['deleted_at'], unique=False)

    # Create filtered unique index for activation_token (allows multiple NULLs)
    # SQL Server doesn't allow multiple NULLs in standard unique indexes
    # Filtered index only enforces uniqueness for non-NULL values
    op.execute("""
        CREATE UNIQUE INDEX ix_users_activation_token
        ON users(activation_token)
        WHERE activation_token IS NOT NULL
    """)

    # Create foreign key constraints (self-referencing)
    # Note: Using NO ACTION instead of SET NULL to avoid SQL Server cascade cycles
    op.create_foreign_key(
        'fk_users_created_by',
        'users', 'users',
        ['created_by'], ['id'],
        ondelete='NO ACTION'
    )
    op.create_foreign_key(
        'fk_users_updated_by',
        'users', 'users',
        ['updated_by'], ['id'],
        ondelete='NO ACTION'
    )


def downgrade() -> None:
    """Remove audit and activation fields from users table"""

    # Drop foreign key constraints first
    op.drop_constraint('fk_users_updated_by', 'users', type_='foreignkey')
    op.drop_constraint('fk_users_created_by', 'users', type_='foreignkey')

    # Drop indexes
    op.execute("DROP INDEX IF EXISTS ix_users_activation_token ON users")
    op.drop_index('ix_users_deleted_at', table_name='users')
    op.drop_index('ix_users_updated_by', table_name='users')
    op.drop_index('ix_users_created_by', table_name='users')

    # Drop columns
    op.drop_column('users', 'is_email_verified')
    op.drop_column('users', 'activation_token_expires')
    op.drop_column('users', 'activation_token')
    op.drop_column('users', 'deleted_at')
    op.drop_column('users', 'updated_by')
    op.drop_column('users', 'created_by')
