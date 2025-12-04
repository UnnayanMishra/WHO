"""add rfp_documents table

Revision ID: 003_add_rfp_documents
Revises: 002_add_projects
Create Date: 2025-11-11 00:00:00.000000

Purpose:
    Add rfp_documents table for tracking uploaded RFP documents (User Story #06)

    Features:
    - Document file tracking (original and stored filenames)
    - Azure Blob Storage integration fields
    - Virus scanning status tracking
    - Soft delete support
    - Foreign keys to projects and users

Business Rules:
    - First document uploaded triggers project status NEW → IN_PROGRESS
    - Documents must pass virus scan before download
    - Only PROJECT_MANAGERS can upload
    - CASCADE delete when project is deleted
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '003_add_rfp_documents'
down_revision = '002_add_projects'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create rfp_documents table

    Columns:
    - id: UUID primary key
    - project_id: Foreign key to projects
    - original_filename: Original uploaded filename
    - stored_filename: Unique filename in Azure Storage
    - file_size_bytes: File size in bytes
    - content_type: MIME type
    - azure_blob_url: Full Azure blob URL
    - azure_container_name: Azure container name
    - virus_scan_status: Scan status (pending, scanning, clean, infected, failed)
    - virus_scan_result: Scan result details
    - virus_scanned_at: Scan completion timestamp
    - uploaded_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    Indexes:
    - project_id (for listing project documents)
    - uploaded_by_user_id (for user activity tracking)
    - virus_scan_status (for filtering by scan status)
    - deleted_at (for excluding deleted documents)
    """

    # Create rfp_documents table
    op.create_table(
        'rfp_documents',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique document identifier'),

        # Project relationship (CASCADE on delete)
        sa.Column('project_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='Project this document belongs to'),

        # File information
        sa.Column('original_filename', sa.String(500), nullable=False,
                  comment='Original filename when uploaded'),
        sa.Column('stored_filename', sa.String(500), nullable=False, unique=True,
                  comment='Unique filename in Azure Blob Storage'),
        sa.Column('file_size_bytes', sa.BigInteger, nullable=False,
                  comment='File size in bytes'),
        sa.Column('content_type', sa.String(255), nullable=False,
                  comment='MIME type (e.g., application/pdf)'),

        # Azure Storage information
        sa.Column('azure_blob_url', sa.String(2000), nullable=False,
                  comment='Full URL to blob in Azure Storage'),
        sa.Column('azure_container_name', sa.String(255), nullable=False,
                  comment='Azure container name (e.g., source-documents)'),

        # Virus scanning
        sa.Column('virus_scan_status', sa.String(50), nullable=False,
                  server_default='pending',
                  comment='Virus scan status: pending, scanning, clean, infected, failed'),
        sa.Column('virus_scan_result', sa.String(1000), nullable=True,
                  comment='Details of virus scan result or error message'),
        sa.Column('virus_scanned_at', sa.DateTime, nullable=True,
                  comment='When virus scan completed'),

        # User relationship
        sa.Column('uploaded_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who uploaded this document'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Record creation timestamp (upload time)'),
        sa.Column('updated_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Record last update timestamp'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp (NULL = not deleted)'),

        # Foreign key constraints
        sa.ForeignKeyConstraint(
            ['project_id'],
            ['projects.id'],
            name='fk_rfp_documents_project_id',
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['uploaded_by_user_id'],
            ['users.id'],
            name='fk_rfp_documents_uploaded_by_user_id',
            ondelete='NO ACTION'
        ),

        # Table comment
        comment='RFP documents uploaded to projects'
    )

    # Create indexes
    op.create_index(
        'ix_rfp_documents_project_id',
        'rfp_documents',
        ['project_id'],
        unique=False
    )
    op.create_index(
        'ix_rfp_documents_uploaded_by_user_id',
        'rfp_documents',
        ['uploaded_by_user_id'],
        unique=False
    )
    op.create_index(
        'ix_rfp_documents_virus_scan_status',
        'rfp_documents',
        ['virus_scan_status'],
        unique=False
    )
    op.create_index(
        'ix_rfp_documents_deleted_at',
        'rfp_documents',
        ['deleted_at'],
        unique=False
    )

    print("Created rfp_documents table with indexes and foreign keys")


def downgrade() -> None:
    """
    Drop rfp_documents table

    Drops all indexes and the table itself.
    """

    # Drop indexes
    op.drop_index('ix_rfp_documents_deleted_at', table_name='rfp_documents')
    op.drop_index('ix_rfp_documents_virus_scan_status', table_name='rfp_documents')
    op.drop_index('ix_rfp_documents_uploaded_by_user_id', table_name='rfp_documents')
    op.drop_index('ix_rfp_documents_project_id', table_name='rfp_documents')

    # Drop table (foreign keys are dropped automatically)
    op.drop_table('rfp_documents')

    print("Dropped rfp_documents table")
