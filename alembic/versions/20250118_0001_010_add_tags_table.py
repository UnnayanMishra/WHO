"""add tags and vendor_proposal_tags tables

Revision ID: 010_add_tags
Revises: 009_add_evaluation_criteria
Create Date: 2025-01-18 00:01:00.000000

Purpose:
    Add tags and vendor_proposal_tags tables for tag management (User Story #05)

    Features:
    - System-level tag management by Super Admin
    - Tag activation/deactivation
    - Auto-creation of tags by Project Managers during proposal upload
    - Many-to-many relationship between tags and vendor proposals
    - Soft delete support

Business Rules:
    - Tag names must be unique (case-insensitive handled at application level)
    - Only ADMIN can manage tags via API
    - Project Managers can auto-create tags during proposal upload
    - INACTIVE tags remain linked to existing proposals
    - INACTIVE tags don't appear in new proposal uploads
    - Cannot delete tag if linked to any proposals
    - Soft delete support (deleted_at timestamp)
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '010_add_tags'
down_revision = '009_add_evaluation_criteria'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create tags and vendor_proposal_tags tables

    tags table:
    - id: UUID primary key
    - name: Tag name (unique, 3-200 characters)
    - status: Tag status (active/inactive)
    - created_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    vendor_proposal_tags table (junction):
    - vendor_proposal_id: Foreign key to vendor_proposals
    - tag_id: Foreign key to tags
    - Composite primary key (vendor_proposal_id, tag_id)

    Indexes:
    - tags: name, status, deleted_at
    - vendor_proposal_tags: vendor_proposal_id, tag_id
    """

    # =================================================================
    # Create tags table
    # =================================================================
    op.create_table(
        'tags',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique identifier for tag'),

        # Tag information
        sa.Column('name', sa.String(200), nullable=False,
                  comment='Tag name (unique)'),
        sa.Column('status', sa.String(20), nullable=False, server_default='active',
                  comment="Tag status: 'active' or 'inactive'"),

        # User relationship
        sa.Column('created_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who created this tag'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record creation timestamp'),
        sa.Column('updated_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record last update timestamp'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp (NULL = not deleted)'),

        # Constraints
        sa.UniqueConstraint('name', name='uq_tags_name'),
    )

    # =================================================================
    # Create indexes on tags table
    # =================================================================
    op.create_index('ix_tags_name', 'tags', ['name'])
    op.create_index('ix_tags_status', 'tags', ['status'])
    op.create_index('ix_tags_deleted_at', 'tags', ['deleted_at'])

    # =================================================================
    # Add foreign key to users
    # =================================================================
    op.create_foreign_key(
        'fk_tags_created_by_user_id',
        'tags', 'users',
        ['created_by_user_id'], ['id'],
        ondelete='NO ACTION'  # SQL Server doesn't support RESTRICT
    )

    # =================================================================
    # Create vendor_proposal_tags junction table
    # =================================================================
    op.create_table(
        'vendor_proposal_tags',

        # Composite primary key
        sa.Column('vendor_proposal_id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Vendor proposal identifier'),
        sa.Column('tag_id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Tag identifier'),
    )

    # =================================================================
    # Create indexes on vendor_proposal_tags table
    # =================================================================
    op.create_index('ix_vendor_proposal_tags_proposal_id', 'vendor_proposal_tags', ['vendor_proposal_id'])
    op.create_index('ix_vendor_proposal_tags_tag_id', 'vendor_proposal_tags', ['tag_id'])

    # =================================================================
    # Add foreign keys for vendor_proposal_tags
    # =================================================================
    op.create_foreign_key(
        'fk_vendor_proposal_tags_vendor_proposal_id',
        'vendor_proposal_tags', 'vendor_proposals',
        ['vendor_proposal_id'], ['id'],
        ondelete='CASCADE'  # Delete tag associations when proposal is deleted
    )

    op.create_foreign_key(
        'fk_vendor_proposal_tags_tag_id',
        'vendor_proposal_tags', 'tags',
        ['tag_id'], ['id'],
        ondelete='CASCADE'  # Delete tag associations when tag is deleted
    )


def downgrade() -> None:
    """
    Remove tags and vendor_proposal_tags tables

    WARNING: This will remove all tags and tag associations!
    Ensure data is backed up before downgrading.
    """

    # =================================================================
    # Drop vendor_proposal_tags table (with foreign keys and indexes)
    # =================================================================
    op.drop_constraint('fk_vendor_proposal_tags_tag_id', 'vendor_proposal_tags', type_='foreignkey')
    op.drop_constraint('fk_vendor_proposal_tags_vendor_proposal_id', 'vendor_proposal_tags', type_='foreignkey')
    op.drop_index('ix_vendor_proposal_tags_tag_id', 'vendor_proposal_tags')
    op.drop_index('ix_vendor_proposal_tags_proposal_id', 'vendor_proposal_tags')
    op.drop_table('vendor_proposal_tags')

    # =================================================================
    # Drop tags table (with foreign key and indexes)
    # =================================================================
    op.drop_constraint('fk_tags_created_by_user_id', 'tags', type_='foreignkey')
    op.drop_index('ix_tags_deleted_at', 'tags')
    op.drop_index('ix_tags_status', 'tags')
    op.drop_index('ix_tags_name', 'tags')
    op.drop_table('tags')

