"""
Score Guideline Model

Purpose:
    SQLAlchemy model for score guideline documents uploaded to projects

    Score guidelines are Excel files containing scoring rules and guidelines
    that are uploaded separately from RFP documents.

AI Context:
    Project Managers upload score guidelines in Excel format.
    These are separate from RFP documents and extracted criteria.

Usage:
    from app.models.score_guideline import ScoreGuideline

    guideline = await db.execute(select(ScoreGuideline).where(ScoreGuideline.project_id == project_id))
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, BigInteger
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class ScoreGuideline(Base):
    """
    Score Guideline model for tracking uploaded scoring guideline files

    Fields:
    - id: Unique guideline identifier (UUID)
    - project_id: Project this guideline belongs to
    - original_filename: Original name of uploaded file
    - stored_filename: Unique filename in storage
    - file_size_bytes: Size of file in bytes
    - content_type: MIME type (Excel files only)
    - storage_url: URL to file in storage
    - uploaded_by_user_id: User who uploaded the guideline
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp

    Relationships:
    - project: Project this guideline belongs to (many-to-one)
    - uploaded_by: User who uploaded the guideline (many-to-one)

    Business Rules:
    - Only Excel files (.xls, .xlsx) allowed
    - Only PROJECT_MANAGERs can upload guidelines
    - Multiple guidelines can be uploaded per project
    """

    __tablename__ = "score_guidelines"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique guideline identifier"
    )

    # Project relationship
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="Project this guideline belongs to"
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
        comment="Unique filename in storage"
    )
    file_size_bytes = Column(
        BigInteger,
        nullable=False,
        comment="File size in bytes"
    )
    content_type = Column(
        String(255),
        nullable=False,
        comment="MIME type (Excel files only)"
    )

    # Storage information
    storage_url = Column(
        String(2000),
        nullable=False,
        comment="URL to file in storage"
    )
    container_name = Column(
        String(255),
        nullable=False,
        comment="Storage container name"
    )

    # User relationship
    uploaded_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        index=True,
        comment="User who uploaded this guideline"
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
        backref="score_guidelines",
        foreign_keys=[project_id]
    )
    uploaded_by = relationship(
        "User",
        foreign_keys=[uploaded_by_user_id]
    )

    def __repr__(self):
        return f"<ScoreGuideline(id={self.id}, filename={self.original_filename})>"

    @property
    def file_size_mb(self) -> float:
        """Get file size in megabytes"""
        return round(self.file_size_bytes / (1024 * 1024), 2)
