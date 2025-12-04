"""add rfp_extractions table

Revision ID: 011_add_extractions
Revises: 010_add_tags
Create Date: 2025-01-20 00:01:00.000000

Purpose:
    Add table for project-level RFP extraction

    Features:
    - Store extracted criteria as JSON (eligibility, evaluation, score)
    - Track extraction status and errors
    - Extraction combines all documents in project

Business Rules:
    - One extraction per project (combines all documents)
    - Extraction criteria are non-editable
    - Re-extraction updates the same record
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '011_add_extractions'
down_revision = '010_add_tags'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create rfp_extractions table for project-level extraction

    rfp_extractions table:
    - id: UUID primary key
    - project_id: Foreign key to projects (unique, one-to-one)
    - extracted_data: JSON with all criteria
    - extraction_status: Status (pending/processing/completed/failed)
    - extraction_error: Error message if failed
    - extracted_at: Completion timestamp
    - created_at, updated_at: Audit timestamps
    """

    # Create rfp_extractions table
    op.create_table(
        'rfp_extractions',
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True),
        sa.Column('project_id', UNIQUEIDENTIFIER, sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False, unique=True),
        sa.Column('extracted_data', sa.Text, nullable=True),
        sa.Column('extraction_status', sa.String(50), nullable=False, default='pending'),
        sa.Column('extraction_error', sa.String(2000), nullable=True),
        sa.Column('extracted_at', sa.DateTime, nullable=True),
        sa.Column('created_at', sa.DateTime, nullable=False, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime, nullable=False, server_default=sa.func.now(), onupdate=sa.func.now()),
    )

    # Create indexes for rfp_extractions
    op.create_index('ix_rfp_extractions_project_id', 'rfp_extractions', ['project_id'])
    op.create_index('ix_rfp_extractions_status', 'rfp_extractions', ['extraction_status'])


def downgrade() -> None:
    """
    Drop rfp_extractions table
    """
    # Drop indexes first
    op.drop_index('ix_rfp_extractions_status', table_name='rfp_extractions')
    op.drop_index('ix_rfp_extractions_project_id', table_name='rfp_extractions')

    # Drop table
    op.drop_table('rfp_extractions')
