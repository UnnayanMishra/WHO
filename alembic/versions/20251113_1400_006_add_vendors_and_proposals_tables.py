"""add vendors and vendor_proposals tables

Revision ID: 006_add_vendors_proposals
Revises: 005_fix_azure_ad_unique
Create Date: 2025-11-13 14:00:00.000000

Purpose:
    Add vendors and vendor_proposals tables for vendor proposal management (User Story #07)

    Features:
    - Vendor registration per project
    - Multiple proposal documents per vendor
    - Azure Blob Storage integration for proposals
    - SharePoint URL reference storage
    - Virus scanning status tracking (auto-approve for MVP)
    - Soft delete support

Business Rules:
    - Vendor names must be unique per project
    - Multiple files can be uploaded per vendor as proposals
    - Virus scanning is placeholder (auto-approved as CLEAN)
    - Only CLEAN proposals can be downloaded
    - CASCADE delete when project or vendor is deleted
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '006_add_vendors_proposals'
down_revision = '005_fix_azure_ad_unique'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create vendors and vendor_proposals tables

    vendors table:
    - id: UUID primary key
    - project_id: Foreign key to projects (CASCADE delete)
    - vendor_name: Vendor/supplier name
    - contact_email, contact_phone: Contact information
    - notes: Additional notes about vendor
    - added_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    vendor_proposals table:
    - id: UUID primary key
    - vendor_id: Foreign key to vendors (CASCADE delete)
    - project_id: Foreign key to projects (CASCADE delete)
    - original_filename: Original uploaded filename
    - stored_filename: Unique filename in storage
    - file_size_bytes: File size in bytes
    - content_type: MIME type
    - sharepoint_url: Optional SharePoint URL
    - azure_blob_url: Full Azure blob URL
    - azure_container_name: Azure container name
    - virus_scan_status: Scan status (default: CLEAN for MVP)
    - virus_scan_result: Scan result details
    - virus_scanned_at: Scan completion timestamp
    - uploaded_by_user_id: Foreign key to users
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    Indexes:
    - vendors: project_id, vendor_name, deleted_at
    - vendor_proposals: vendor_id, project_id, virus_scan_status, deleted_at, stored_filename (unique)
    """

    # =================================================================
    # Create vendors table
    # =================================================================
    op.create_table(
        'vendors',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique identifier for vendor'),

        # Project relationship (CASCADE on delete)
        sa.Column('project_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='Project this vendor belongs to'),

        # User relationship
        sa.Column('added_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who added this vendor'),

        # Vendor information
        sa.Column('vendor_name', sa.String(255), nullable=False,
                  comment='Name of the vendor/supplier'),
        sa.Column('contact_email', sa.String(255), nullable=True,
                  comment='Vendor contact email address'),
        sa.Column('contact_phone', sa.String(50), nullable=True,
                  comment='Vendor contact phone number'),
        sa.Column('notes', sa.String(None), nullable=True,
                  comment='Additional notes about the vendor'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Timestamp when vendor was added'),
        sa.Column('updated_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Timestamp when vendor was last updated'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp'),

        # Foreign key constraints
        sa.ForeignKeyConstraint(
            ['project_id'],
            ['projects.id'],
            name='fk_vendors_project_id',
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['added_by_user_id'],
            ['users.id'],
            name='fk_vendors_added_by_user_id',
            ondelete='NO ACTION'
        ),

        # Unique constraint: vendor name per project
        sa.UniqueConstraint(
            'project_id',
            'vendor_name',
            name='uq_vendor_name_per_project'
        ),

        # Table comment
        comment='Vendors participating in RFP projects'
    )

    # Create indexes for vendors table
    op.create_index(
        'ix_vendors_project_id',
        'vendors',
        ['project_id'],
        unique=False
    )
    op.create_index(
        'ix_vendors_vendor_name',
        'vendors',
        ['vendor_name'],
        unique=False
    )
    op.create_index(
        'ix_vendors_deleted_at',
        'vendors',
        ['deleted_at'],
        unique=False
    )

    print("Created vendors table with indexes and foreign keys")

    # =================================================================
    # Create vendor_proposals table
    # =================================================================
    op.create_table(
        'vendor_proposals',

        # Primary key
        sa.Column('id', UNIQUEIDENTIFIER, primary_key=True, nullable=False,
                  comment='Unique identifier for vendor proposal'),

        # Foreign Keys
        sa.Column('vendor_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='Vendor who submitted this proposal'),
        sa.Column('project_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='Project this proposal belongs to'),
        sa.Column('uploaded_by_user_id', UNIQUEIDENTIFIER, nullable=False,
                  comment='User who uploaded this proposal'),

        # File information
        sa.Column('original_filename', sa.String(500), nullable=False,
                  comment='Original filename as uploaded by user'),
        sa.Column('stored_filename', sa.String(500), nullable=False, unique=True,
                  comment='Unique filename in storage (timestamped)'),
        sa.Column('file_size_bytes', sa.BigInteger, nullable=False,
                  comment='File size in bytes'),
        sa.Column('content_type', sa.String(255), nullable=False,
                  comment='MIME type of the file (e.g., application/pdf)'),

        # SharePoint Integration
        sa.Column('sharepoint_url', sa.String(2000), nullable=True,
                  comment='Optional SharePoint URL for additional documents'),

        # Azure Storage information
        sa.Column('azure_blob_url', sa.String(2000), nullable=True,
                  comment='Full URL to blob in Azure Storage'),
        sa.Column('azure_container_name', sa.String(255), nullable=True,
                  comment='Azure container name (e.g., vendor-proposals)'),

        # Virus scanning (Placeholder - Auto-approved)
        sa.Column('virus_scan_status', sa.String(50), nullable=False,
                  server_default='clean',
                  comment='Virus scan status (default: CLEAN for MVP)'),
        sa.Column('virus_scan_result', sa.String(1000), nullable=True,
                  comment='Result details from virus scan'),
        sa.Column('virus_scanned_at', sa.DateTime, nullable=True,
                  comment='Timestamp when virus scan completed'),

        # Audit fields
        sa.Column('created_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Timestamp when proposal was uploaded'),
        sa.Column('updated_at', sa.DateTime, nullable=False,
                  server_default=sa.text('GETUTCDATE()'),
                  comment='Timestamp when proposal was last updated'),
        sa.Column('deleted_at', sa.DateTime, nullable=True,
                  comment='Soft delete timestamp'),

        # Foreign key constraints
        sa.ForeignKeyConstraint(
            ['vendor_id'],
            ['vendors.id'],
            name='fk_vendor_proposals_vendor_id',
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['project_id'],
            ['projects.id'],
            name='fk_vendor_proposals_project_id',
            ondelete='NO ACTION'  # NO ACTION to avoid cascade path conflict with vendor_id
        ),
        sa.ForeignKeyConstraint(
            ['uploaded_by_user_id'],
            ['users.id'],
            name='fk_vendor_proposals_uploaded_by_user_id',
            ondelete='NO ACTION'
        ),

        # Table comment
        comment='Vendor proposal documents uploaded to projects'
    )

    # Create indexes for vendor_proposals table
    op.create_index(
        'ix_vendor_proposals_vendor_id',
        'vendor_proposals',
        ['vendor_id'],
        unique=False
    )
    op.create_index(
        'ix_vendor_proposals_project_id',
        'vendor_proposals',
        ['project_id'],
        unique=False
    )
    op.create_index(
        'ix_vendor_proposals_virus_scan_status',
        'vendor_proposals',
        ['virus_scan_status'],
        unique=False
    )
    op.create_index(
        'ix_vendor_proposals_deleted_at',
        'vendor_proposals',
        ['deleted_at'],
        unique=False
    )
    op.create_index(
        'ix_vendor_proposals_stored_filename',
        'vendor_proposals',
        ['stored_filename'],
        unique=True
    )

    print("Created vendor_proposals table with indexes and foreign keys")


def downgrade() -> None:
    """
    Drop vendor_proposals and vendors tables

    Drops vendor_proposals first (has FK to vendors),
    then vendors table.
    """

    # Drop vendor_proposals table first (has FK to vendors)
    op.drop_index('ix_vendor_proposals_stored_filename', table_name='vendor_proposals')
    op.drop_index('ix_vendor_proposals_deleted_at', table_name='vendor_proposals')
    op.drop_index('ix_vendor_proposals_virus_scan_status', table_name='vendor_proposals')
    op.drop_index('ix_vendor_proposals_project_id', table_name='vendor_proposals')
    op.drop_index('ix_vendor_proposals_vendor_id', table_name='vendor_proposals')
    op.drop_table('vendor_proposals')
    print("Dropped vendor_proposals table")

    # Drop vendors table
    op.drop_index('ix_vendors_deleted_at', table_name='vendors')
    op.drop_index('ix_vendors_vendor_name', table_name='vendors')
    op.drop_index('ix_vendors_project_id', table_name='vendors')
    op.drop_table('vendors')
    print("Dropped vendors table")
