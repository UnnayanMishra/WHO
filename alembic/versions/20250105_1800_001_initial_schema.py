"""
Initial database schema for authentication

Revision ID: 001_initial_schema
Revises:
Create Date: 2025-01-05 18:00:00.000000

Description:
    Creates initial tables for authentication system:
    - users: User accounts with Azure AD SSO integration
    - token_blacklist: Blacklisted JWT tokens (logout functionality)

AI Context:
    This is the initial migration that creates the database schema.
    Uses SQL Server-specific types (UNIQUEIDENTIFIER, NVARCHAR).

Tables Created:
    1. users
       - id: UNIQUEIDENTIFIER (primary key)
       - email: NVARCHAR(255) UNIQUE
       - first_name, last_name: NVARCHAR(100)
       - azure_ad_object_id: NVARCHAR(255) UNIQUE
       - role: NVARCHAR(50) (admin, rfp_manager)
       - status: NVARCHAR(50) (active, inactive)
       - failed_login_attempts: INT
       - is_locked: BIT
       - locked_until: DATETIME2
       - last_login_at: DATETIME2
       - created_at, updated_at: DATETIME2

    2. token_blacklist
       - id: UNIQUEIDENTIFIER (primary key)
       - token_jti: NVARCHAR(255) UNIQUE (JWT ID)
       - user_id: UNIQUEIDENTIFIER (foreign key to users)
       - token_type: NVARCHAR(50) (access, refresh)
       - blacklisted_at: DATETIME2
       - expires_at: DATETIME2

    Indexes:
       - users.email (unique)
       - users.azure_ad_object_id (unique)
       - token_blacklist.token_jti (unique)
       - token_blacklist.expires_at (for cleanup queries)
       - token_blacklist.(token_jti, expires_at) (composite for validation)
       - token_blacklist.(user_id, token_type) (for user queries)
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mssql

# revision identifiers, used by Alembic.
revision: str = '001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """
    Create initial schema

    Creates users and token_blacklist tables with proper indexes.
    """
    # Create users table
    op.create_table(
        'users',
        sa.Column('id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('first_name', sa.String(length=100), nullable=False),
        sa.Column('last_name', sa.String(length=100), nullable=False),
        sa.Column('azure_ad_object_id', sa.String(length=255), nullable=True),
        sa.Column('role', sa.String(length=50), nullable=False),
        sa.Column('status', sa.String(length=50), nullable=False),
        sa.Column('failed_login_attempts', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('is_locked', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('locked_until', sa.DateTime(), nullable=True),
        sa.Column('last_login_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email', name='uq_users_email'),
        sa.UniqueConstraint('azure_ad_object_id', name='uq_users_azure_ad_object_id')
    )

    # Create indexes on users table
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    op.create_index('ix_users_azure_ad_object_id', 'users', ['azure_ad_object_id'], unique=False)

    # Create token_blacklist table
    op.create_table(
        'token_blacklist',
        sa.Column('id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('token_jti', sa.String(length=255), nullable=False),
        sa.Column('user_id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('token_type', sa.String(length=50), nullable=False),
        sa.Column('blacklisted_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.Column('expires_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_token_blacklist_user_id'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('token_jti', name='uq_token_blacklist_token_jti')
    )

    # Create indexes on token_blacklist table
    op.create_index('ix_token_blacklist_token_jti', 'token_blacklist', ['token_jti'], unique=True)
    op.create_index('ix_token_blacklist_expires_at', 'token_blacklist', ['expires_at'], unique=False)
    op.create_index('idx_token_jti_expires', 'token_blacklist', ['token_jti', 'expires_at'], unique=False)
    op.create_index('idx_user_token_type', 'token_blacklist', ['user_id', 'token_type'], unique=False)


def downgrade() -> None:
    """
    Drop initial schema

    Removes all tables and indexes created in upgrade.
    """
    # Drop token_blacklist table (with indexes)
    op.drop_index('idx_user_token_type', table_name='token_blacklist')
    op.drop_index('idx_token_jti_expires', table_name='token_blacklist')
    op.drop_index('ix_token_blacklist_expires_at', table_name='token_blacklist')
    op.drop_index('ix_token_blacklist_token_jti', table_name='token_blacklist')
    op.drop_table('token_blacklist')

    # Drop users table (with indexes)
    op.drop_index('ix_users_azure_ad_object_id', table_name='users')
    op.drop_index('ix_users_email', table_name='users')
    op.drop_table('users')
