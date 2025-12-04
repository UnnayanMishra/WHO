"""
Vendor Proposal Model for RFP Generation Tool

Purpose:
    SQLAlchemy model for vendor proposal documents uploaded to projects

    Supports:
    - Multiple proposal documents per vendor
    - Azure Blob Storage integration
    - SharePoint URL reference storage
    - Virus scanning status tracking (auto-approve for MVP)
    - Soft delete functionality

AI Context:
    Proposals are uploaded by RFP Managers for specific vendors.
    Multiple files can be uploaded per vendor.
    Virus scanning is auto-approved (status set to CLEAN) as placeholder for future implementation.

Usage:
    from app.models.vendor_proposal import VendorProposal
    from app.models.rfp_document import VirusScanStatus

    proposal = await db.execute(
        select(VendorProposal).where(VendorProposal.vendor_id == vendor_id)
    )
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, BigInteger, Index
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base
from app.models.rfp_document import VirusScanStatus
from app.models.enums import EligibilityStatus


class VendorProposal(Base):
    """
    Vendor Proposal Model

    Represents a proposal document submitted by a vendor for an RFP project.
    Each vendor can submit multiple proposal documents.

    Fields:
        - id: Unique proposal identifier (UUID)
        - vendor_id: Vendor who submitted this proposal
        - project_id: Project this proposal belongs to
        - original_filename: Original name of uploaded file
        - stored_filename: Unique filename in storage (timestamped)
        - file_size_bytes: Size of file in bytes
        - content_type: MIME type (e.g., application/pdf)
        - sharepoint_url: Optional SharePoint URL for reference
        - azure_blob_url: Full URL to blob in Azure Storage
        - azure_container_name: Azure container name (e.g., "vendor-proposals")
        - virus_scan_status: Current virus scan status (default: CLEAN for MVP)
        - virus_scan_result: Details of virus scan (if applicable)
        - virus_scanned_at: When virus scan completed
        - uploaded_by_user_id: User who uploaded the proposal
        - created_at, updated_at: Audit timestamps
        - deleted_at: Soft delete timestamp (NULL = not deleted)

    Relationships:
        - vendor: Vendor who submitted the proposal (many-to-one)
        - project: Project this proposal belongs to (many-to-one)
        - uploaded_by: User who uploaded the proposal (many-to-one)

    Business Rules:
        - Proposals cascade delete when vendor is deleted
        - Proposals cascade delete when project is deleted
        - stored_filename must be unique (enforced by database)
        - Virus scanning is placeholder (auto-approved as CLEAN)
        - Only CLEAN proposals can be downloaded
    """

    __tablename__ = "vendor_proposals"

    # Primary Key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        nullable=False,
        comment="Unique identifier for vendor proposal"
    )

    # Foreign Keys
    vendor_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="Vendor who submitted this proposal"
    )

    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="NO ACTION"),  # NO ACTION to avoid cascade path conflict
        nullable=False,
        index=True,
        comment="Project this proposal belongs to"
    )

    uploaded_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who uploaded this proposal"
    )

    # File Information
    original_filename = Column(
        String(500),
        nullable=False,
        comment="Original filename as uploaded by user"
    )

    stored_filename = Column(
        String(500),
        nullable=False,
        unique=True,
        index=True,
        comment="Unique filename in storage (timestamped)"
    )

    file_size_bytes = Column(
        BigInteger,
        nullable=False,
        comment="File size in bytes"
    )

    content_type = Column(
        String(255),
        nullable=False,
        comment="MIME type of the file (e.g., application/pdf)"
    )

    # SharePoint Integration
    sharepoint_url = Column(
        String(2000),
        nullable=True,
        comment="Optional SharePoint URL for additional documents"
    )

    # Azure Storage Information
    azure_blob_url = Column(
        String(2000),
        nullable=True,
        comment="Full URL to blob in Azure Storage"
    )

    azure_container_name = Column(
        String(255),
        nullable=True,
        comment="Azure container name (e.g., vendor-proposals)"
    )

    # Virus Scanning (Placeholder - Auto-approved)
    virus_scan_status = Column(
        String(50),
        nullable=False,
        default=VirusScanStatus.CLEAN.value,
        index=True,
        comment="Virus scan status (default: CLEAN for MVP)"
    )

    virus_scan_result = Column(
        String(1000),
        nullable=True,
        comment="Result details from virus scan"
    )

    virus_scanned_at = Column(
        DateTime,
        nullable=True,
        comment="Timestamp when virus scan completed"
    )

    # Eligibility Testing
    eligibility_status = Column(
        String(50),
        nullable=False,
        default=EligibilityStatus.PENDING.value,
        index=True,
        comment="Eligibility test status: pending/passed/failed/error"
    )

    last_eligibility_test_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("proposal_eligibility_tests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        comment="Most recent eligibility test run for this proposal"
    )

    # Timestamps
    created_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        comment="Timestamp when proposal was uploaded"
    )

    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        comment="Timestamp when proposal was last updated"
    )

    # Soft Delete
    deleted_at = Column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp"
    )

    # Relationships
    vendor = relationship(
        "Vendor",
        back_populates="proposals",
        lazy="selectin"
    )

    project = relationship(
        "Project",
        back_populates="vendor_proposals",
        lazy="selectin"
    )

    uploaded_by = relationship(
        "User",
        foreign_keys=[uploaded_by_user_id],
        lazy="selectin"
    )

    # Many-to-many relationship with tags
    tags = relationship(
        "Tag",
        secondary="vendor_proposal_tags",
        back_populates="proposals",
        lazy="selectin"
    )

    # Eligibility testing relationships
    eligibility_tests = relationship(
        "ProposalEligibilityTest",
        back_populates="vendor_proposal",
        foreign_keys="ProposalEligibilityTest.vendor_proposal_id",
        primaryjoin="VendorProposal.id==ProposalEligibilityTest.vendor_proposal_id",
        cascade="all, delete-orphan",
        order_by="desc(ProposalEligibilityTest.tested_at)"
    )

    last_eligibility_test = relationship(
        "ProposalEligibilityTest",
        foreign_keys=[last_eligibility_test_id],
        primaryjoin="VendorProposal.last_eligibility_test_id==ProposalEligibilityTest.id",
        lazy="selectin"
    )

    # Table Args - Indexes
    __table_args__ = (
        Index('ix_vendor_proposals_vendor_id', 'vendor_id'),
        Index('ix_vendor_proposals_project_id', 'project_id'),
        Index('ix_vendor_proposals_virus_scan_status', 'virus_scan_status'),
        Index('ix_vendor_proposals_deleted_at', 'deleted_at'),
        Index('ix_vendor_proposals_stored_filename', 'stored_filename'),
    )

    def __repr__(self):
        return (
            f"<VendorProposal(id={self.id}, vendor_id={self.vendor_id}, "
            f"filename={self.original_filename})>"
        )

    @property
    def file_size_mb(self) -> float:
        """Convert file size from bytes to megabytes"""
        return round(self.file_size_bytes / (1024 * 1024), 2)

    @property
    def is_downloadable(self) -> bool:
        """Check if proposal can be downloaded (virus scan status = CLEAN)"""
        return self.virus_scan_status == VirusScanStatus.CLEAN.value

    @property
    def is_eligible(self) -> bool:
        """Check if proposal passed eligibility test"""
        return self.eligibility_status == EligibilityStatus.PASSED.value

    @property
    def eligibility_pending(self) -> bool:
        """Check if eligibility test has not been run yet"""
        return self.eligibility_status == EligibilityStatus.PENDING.value
