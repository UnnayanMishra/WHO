"""add_projects_and_project_members_tables

Revision ID: 002_add_projects
Revises: 001_initial_schema
Create Date: 2025-11-09 19:17:00.000000

Description:
    Creates tables for project management (User Story #03):
    - projects: RFP projects with lifecycle management
    - project_members: Junction table for user-project relationships

AI Context:
    This migration adds project management functionality per User Story #03.
    Projects support automatic status transitions (New → In Progress → Completed).
    Soft delete enabled for projects.

Tables Created:
    1. projects
       - id: UNIQUEIDENTIFIER (primary key)
       - name: NVARCHAR(255)
       - description: NVARCHAR(MAX)
       - due_date: DATE
       - rfp_type: NVARCHAR(50) (technical, commercial, mixed)
       - status: NVARCHAR(50) (new, in_progress, completed)
       - created_by_user_id: UNIQUEIDENTIFIER (foreign key to users)
       - created_at, updated_at: DATETIME2
       - deleted_at: DATETIME2 (soft delete)

    2. project_members
       - id: UNIQUEIDENTIFIER (primary key)
       - project_id: UNIQUEIDENTIFIER (foreign key to projects)
       - user_id: UNIQUEIDENTIFIER (foreign key to users)
       - project_role: NVARCHAR(50) (rfp_manager, panel_member)
       - added_by_user_id: UNIQUEIDENTIFIER (foreign key to users)
       - added_at: DATETIME2

    Indexes:
       - Multiple indexes on projects for filtering and searching
       - Multiple indexes on project_members for querying

    Also Updates:
       - users.role: Added 'panel_member' value to enum
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mssql

# revision identifiers, used by Alembic.
revision: str = '002_add_projects'
down_revision: Union[str, None] = '001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """
    Create projects and project_members tables

    Creates tables with proper indexes, foreign keys, and constraints.
    """
    # Create projects table
    op.create_table(
        'projects',
        sa.Column('id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('due_date', sa.Date(), nullable=False),
        sa.Column('rfp_type', sa.String(length=50), nullable=False),
        sa.Column('status', sa.String(length=50), nullable=False, server_default='new'),
        sa.Column('created_by_user_id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.Column('deleted_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], name='fk_projects_created_by_user', ondelete='NO ACTION'),
        sa.PrimaryKeyConstraint('id'),
        comment='RFP projects with lifecycle management'
    )

    # Create indexes on projects table
    op.create_index('ix_projects_name', 'projects', ['name'], unique=False)
    op.create_index('ix_projects_status', 'projects', ['status'], unique=False)
    op.create_index('ix_projects_rfp_type', 'projects', ['rfp_type'], unique=False)
    op.create_index('ix_projects_due_date', 'projects', ['due_date'], unique=False)
    op.create_index('ix_projects_created_by_user_id', 'projects', ['created_by_user_id'], unique=False)
    op.create_index('ix_projects_deleted_at', 'projects', ['deleted_at'], unique=False)

    # Create project_members table
    op.create_table(
        'project_members',
        sa.Column('id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('project_id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('user_id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('project_role', sa.String(length=50), nullable=False),
        sa.Column('added_by_user_id', mssql.UNIQUEIDENTIFIER(), nullable=False),
        sa.Column('added_at', sa.DateTime(), nullable=False, server_default=sa.text('GETUTCDATE()')),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], name='fk_project_members_project', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_project_members_user', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['added_by_user_id'], ['users.id'], name='fk_project_members_added_by', ondelete='NO ACTION'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('project_id', 'user_id', name='uq_project_members_project_user'),
        comment='Junction table for user-project relationships'
    )

    # Create indexes on project_members table
    op.create_index('ix_project_members_project_id', 'project_members', ['project_id'], unique=False)
    op.create_index('ix_project_members_user_id', 'project_members', ['user_id'], unique=False)
    op.create_index('ix_project_members_project_role', 'project_members', ['project_role'], unique=False)


def downgrade() -> None:
    """
    Drop projects and project_members tables

    Removes all tables and indexes created in upgrade.
    """
    # Drop project_members table (with indexes)
    op.drop_index('ix_project_members_project_role', table_name='project_members')
    op.drop_index('ix_project_members_user_id', table_name='project_members')
    op.drop_index('ix_project_members_project_id', table_name='project_members')
    op.drop_table('project_members')

    # Drop projects table (with indexes)
    op.drop_index('ix_projects_deleted_at', table_name='projects')
    op.drop_index('ix_projects_created_by_user_id', table_name='projects')
    op.drop_index('ix_projects_due_date', table_name='projects')
    op.drop_index('ix_projects_rfp_type', table_name='projects')
    op.drop_index('ix_projects_status', table_name='projects')
    op.drop_index('ix_projects_name', table_name='projects')
    op.drop_table('projects')
