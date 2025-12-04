"""add evaluation_criteria table

Revision ID: 009_add_evaluation_criteria
Revises: 008_make_rfp_type_nullable
Create Date: 2025-01-17 00:01:00.000000

Purpose:
    Add evaluation_criteria table for evaluation criterion management (User Story #04)

    Features:
    - System-level evaluation criteria management by Super Admin
    - Criteria activation/deactivation
    - Criteria with AI system prompts for RFP assessments
    - Soft delete support

Business Rules:
    - Criterion names must be unique (case-insensitive handled at application level)
    - Only ADMIN can manage criteria
    - INACTIVE criteria remain linked to existing projects
    - INACTIVE criteria don't appear in new project setup dropdown
    - Cannot delete criterion if linked to any active project
    - Soft delete support (deleted_at timestamp)
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '009_add_evaluation_criteria'
down_revision = '008_make_rfp_type_nullable'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create evaluation_criteria table

    evaluation_criteria table:
    - id: UUID primary key
    - name: Criterion name (unique, 3-200 characters)
    - system_prompt: AI system prompt for evaluation (required)
    - status: Criterion status (active/inactive)
    - created_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    Indexes:
    - evaluation_criteria: name, status, deleted_at
    """

    # =================================================================
    # Create evaluation_criteria table
    # =================================================================
    op.create_table(
        'evaluation_criteria',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique identifier for evaluation criterion'),

        # Criterion information
        sa.Column('name', sa.String(200), nullable=False,
                  comment='Criterion name (unique)'),
        sa.Column('system_prompt', sa.Text, nullable=False,
                  comment='AI system prompt for criterion evaluation'),
        sa.Column('status', sa.String(20), nullable=False, server_default='active',
                  comment="Criterion status: 'active' or 'inactive'"),

        # User relationship
        sa.Column('created_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who created this criterion'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record creation timestamp'),
        sa.Column('updated_at', sa.DateTime, nullable=False, server_default=sa.func.getdate(),
                  comment='Record last update timestamp'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp (NULL = not deleted)'),

        # Constraints
        sa.UniqueConstraint('name', name='uq_evaluation_criteria_name'),
    )

    # =================================================================
    # Create indexes on evaluation_criteria table
    # =================================================================
    op.create_index('ix_evaluation_criteria_name', 'evaluation_criteria', ['name'])
    op.create_index('ix_evaluation_criteria_status', 'evaluation_criteria', ['status'])
    op.create_index('ix_evaluation_criteria_deleted_at', 'evaluation_criteria', ['deleted_at'])

    # =================================================================
    # Add foreign key to users
    # =================================================================
    op.create_foreign_key(
        'fk_evaluation_criteria_created_by_user_id',
        'evaluation_criteria', 'users',
        ['created_by_user_id'], ['id'],
        ondelete='NO ACTION'  # SQL Server doesn't support RESTRICT
    )

    # NOTE: Future enhancement - When projects start using criteria, create:
    # project_evaluation_criteria table (many-to-many: projects ↔ evaluation_criteria)
    # This will enable "used in active projects" check before deletion


def downgrade() -> None:
    """
    Remove evaluation_criteria table

    WARNING: This will remove all evaluation criteria data!
    Ensure data is backed up before downgrading.
    """

    # =================================================================
    # Drop foreign key and indexes from evaluation_criteria table
    # =================================================================
    op.drop_constraint('fk_evaluation_criteria_created_by_user_id', 'evaluation_criteria', type_='foreignkey')
    op.drop_index('ix_evaluation_criteria_deleted_at', 'evaluation_criteria')
    op.drop_index('ix_evaluation_criteria_status', 'evaluation_criteria')
    op.drop_index('ix_evaluation_criteria_name', 'evaluation_criteria')

    # =================================================================
    # Drop evaluation_criteria table (with unique constraint)
    # =================================================================
    op.drop_table('evaluation_criteria')
