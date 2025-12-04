"""add categories table and update projects

Revision ID: 007_add_categories
Revises: 006_add_vendors_proposals
Create Date: 2025-01-17 00:00:00.000000

Purpose:
    Add categories table for RFP category management (User Story #03)
    Update projects table to reference categories instead of rfp_type enum

    Features:
    - System-level category management
    - Category activation/deactivation
    - Replace rfp_type enum with dynamic categories
    - Soft delete support

Business Rules:
    - Category names must be unique (case-insensitive)
    - Only ADMIN can manage categories
    - INACTIVE categories remain linked to existing projects
    - INACTIVE categories don't appear in new project dropdown
    - Cannot delete category if linked to any active project
    - Soft delete support (deleted_at timestamp)
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '007_add_categories'
down_revision = '006_add_vendors_proposals'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create categories table and add category_id to projects

    categories table:
    - id: UUID primary key
    - name: Category name (unique, 3-100 characters)
    - description: Optional category description
    - status: Category status (active/inactive)
    - created_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    projects table changes:
    - Add category_id column (nullable initially for migration)
    - Add foreign key to categories (RESTRICT on delete)
    - Keep rfp_type temporarily (for rollback safety)

    Indexes:
    - categories: name, status, deleted_at
    - projects: category_id
    """

    # =================================================================
    # Create categories table
    # =================================================================
    op.create_table(
        'categories',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique identifier for category'),

        # Category information
        sa.Column('name', sa.String(100), nullable=False,
                  comment='Category name (unique)'),
        sa.Column('description', sa.Text, nullable=True,
                  comment='Optional category description'),
        sa.Column('status', sa.String(20), nullable=False, server_default='active',
                  comment="Category status: 'active' or 'inactive'"),

        # User relationship
        sa.Column('created_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who created this category'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record creation timestamp'),
        sa.Column('updated_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record last update timestamp'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp (NULL = not deleted)'),

        # Constraints
        sa.UniqueConstraint('name', name='uq_categories_name'),
    )

    # =================================================================
    # Create indexes on categories table
    # =================================================================
    op.create_index('ix_categories_name', 'categories', ['name'])
    op.create_index('ix_categories_status', 'categories', ['status'])
    op.create_index('ix_categories_deleted_at', 'categories', ['deleted_at'])

    # =================================================================
    # Add foreign key to users
    # =================================================================
    op.create_foreign_key(
        'fk_categories_created_by_user_id',
        'categories', 'users',
        ['created_by_user_id'], ['id'],
        ondelete='NO ACTION'
    )

    # =================================================================
    # Add category_id column to projects table
    # =================================================================
    op.add_column(
        'projects',
        sa.Column('category_id', UNIQUEIDENTIFIER, nullable=True,
                  comment='Foreign key to categories table')
    )

    # =================================================================
    # Create index on projects.category_id
    # =================================================================
    op.create_index('ix_projects_category_id', 'projects', ['category_id'])

    # =================================================================
    # Add foreign key from projects to categories
    # =================================================================
    op.create_foreign_key(
        'fk_projects_category_id',
        'projects', 'categories',
        ['category_id'], ['id'],
        ondelete='NO ACTION'  # Prevent deletion of categories in use (SQL Server doesn't support RESTRICT)
    )

    # NOTE: rfp_type column in projects is kept temporarily for data migration
    # Will be made nullable via separate migration after data migration completes
    # category_id is nullable initially to allow existing data migration


def downgrade() -> None:
    """
    Remove categories table and category_id from projects

    WARNING: This will remove all category data!
    Ensure data is backed up before downgrading.
    """

    # =================================================================
    # Drop foreign key and index from projects table
    # =================================================================
    op.drop_constraint('fk_projects_category_id', 'projects', type_='foreignkey')
    op.drop_index('ix_projects_category_id', 'projects')

    # =================================================================
    # Drop category_id column from projects
    # =================================================================
    op.drop_column('projects', 'category_id')

    # =================================================================
    # Drop categories table (with all constraints and indexes)
    # =================================================================
    op.drop_constraint('fk_categories_created_by_user_id', 'categories', type_='foreignkey')
    op.drop_index('ix_categories_deleted_at', 'categories')
    op.drop_index('ix_categories_status', 'categories')
    op.drop_index('ix_categories_name', 'categories')
    op.drop_table('categories')
