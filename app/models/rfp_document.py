"""
RFP Document Model

Purpose:
    SQLAlchemy model for RFP documents uploaded to projects

    Supports:
    - Document upload and storage tracking
    - Azure Blob Storage integration
    - Virus scanning status tracking
    - Soft delete functionality

AI Context:
    Documents are uploaded to Azure Blob Storage and tracked in database.
    First document uploaded triggers project status change: NEW → IN_PROGRESS.
    Virus scanning is performed asynchronously after upload.

Usage:
    from app.models.rfp_document import RFPDocument, VirusScanStatus

    document = await db.execute(select(RFPDocument).where(RFPDocument.id == doc_id))
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, BigInteger
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.db.base import Base


class VirusScanStatus(str, enum.Enum):
    """
    Virus scan status for uploaded documents

    PENDING: Document uploaded, waiting for scan
    SCANNING: Scan in progress
    CLEAN: Document passed virus scan
    INFECTED: Document failed virus scan (quarantined)
    FAILED: Scan could not be completed (technical error)

    Business Rules:
    - Documents cannot be downloaded until status = CLEAN
    - INFECTED documents are quarantined and not accessible
    - FAILED documents can be rescanned
    """
    PENDING = "pending"
    SCANNING = "scanning"
    CLEAN = "clean"
    INFECTED = "infected"
    FAILED = "failed"


class RFPDocument(Base):
    """
    RFP Document model for tracking uploaded files

    Fields:
    - id: Unique document identifier (UUID)
    - project_id: Project this document belongs to
    - original_filename: Original name of uploaded file
    - stored_filename: Unique filename in Azure Blob Storage
    - file_size_bytes: Size of file in bytes
    - content_type: MIME type (e.g., application/pdf)
    - azure_blob_url: Full URL to blob in Azure Storage
    - azure_container_name: Azure container name (e.g., "rfp-documents")
    - virus_scan_status: Current virus scan status
    - virus_scan_result: Details of virus scan (if applicable)
    - virus_scanned_at: When virus scan completed
    - uploaded_by_user_id: User who uploaded the document
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp (NULL = not deleted)

    Relationships:
    - project: Project this document belongs to (many-to-one)
    - uploaded_by: User who uploaded the document (many-to-one)

    Business Rules:
    - First document uploaded transitions project NEW → IN_PROGRESS
    - Documents must pass virus scan before being downloadable
    - Only PROJECT_MANAGERs can upload documents
    - All project members can download CLEAN documents
    - Soft delete removes from UI but keeps in Azure Storage

    Indexes:
    - project_id (for listing project documents)
    - uploaded_by_user_id (for user activity tracking)
    - virus_scan_status (for filtering by scan status)
    - deleted_at (for excluding deleted documents)
    """

    __tablename__ = "rfp_documents"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique document identifier"
    )

    # Project relationship
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="Project this document belongs to"
    )

    # File information
    original_filename = Column(
        String(500),
        nullable=False,
        comment="Original filename when uploaded"
    )
    stored_filename = Column(
        String(500),
        nullable=False,
        unique=True,
        comment="Unique filename in Azure Blob Storage"
    )
    file_size_bytes = Column(
        BigInteger,
        nullable=False,
        comment="File size in bytes"
    )
    content_type = Column(
        String(255),
        nullable=False,
        comment="MIME type (e.g., application/pdf)"
    )

    # Azure Storage information
    azure_blob_url = Column(
        String(2000),
        nullable=False,
        comment="Full URL to blob in Azure Storage"
    )
    azure_container_name = Column(
        String(255),
        nullable=False,
        comment="Azure container name (e.g., source-documents)"
    )

    # Virus scanning
    virus_scan_status = Column(
        String(50),
        nullable=False,
        default=VirusScanStatus.PENDING.value,
        index=True,
        comment="Virus scan status: pending, scanning, clean, infected, failed"
    )
    virus_scan_result = Column(
        String(1000),
        nullable=True,
        comment="Details of virus scan result or error message"
    )
    virus_scanned_at = Column(
        DateTime,
        nullable=True,
        comment="When virus scan completed"
    )

    # User relationship
    uploaded_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        index=True,
        comment="User who uploaded this document"
    )

    # Audit fields
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="Record creation timestamp (upload time)"
    )
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        comment="Record last update timestamp"
    )
    deleted_at = Column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp (NULL = not deleted)"
    )

    # Relationships
    project = relationship(
        "Project",
        back_populates="documents",
        foreign_keys=[project_id]
    )
    uploaded_by = relationship(
        "User",
        foreign_keys=[uploaded_by_user_id],
        back_populates="uploaded_documents"
    )
    extracted_criteria = relationship(
        "EligibilityCriterion",
        back_populates="extracted_from_document",
        foreign_keys="EligibilityCriterion.extracted_from_document_id"
    )

    def __repr__(self):
        return f"<RFPDocument(id={self.id}, filename={self.original_filename}, status={self.virus_scan_status})>"

    @property
    def is_downloadable(self) -> bool:
        """
        Check if document can be downloaded

        Returns:
            bool: True if virus scan status is CLEAN and not deleted
        """
        return (
            self.virus_scan_status == VirusScanStatus.CLEAN.value
            and self.deleted_at is None
        )

    @property
    def file_size_mb(self) -> float:
        """
        Get file size in megabytes

        Returns:
            float: File size in MB (rounded to 2 decimals)
        """
        return round(self.file_size_bytes / (1024 * 1024), 2)

    def is_scan_complete(self) -> bool:
        """
        Check if virus scan has completed (success or failure)

        Returns:
            bool: True if scan is in terminal state (clean, infected, or failed)
        """
        terminal_states = [
            VirusScanStatus.CLEAN.value,
            VirusScanStatus.INFECTED.value,
            VirusScanStatus.FAILED.value
        ]
        return self.virus_scan_status in terminal_states
