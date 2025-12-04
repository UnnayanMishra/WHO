"""
RFP Extraction Model

Purpose:
    SQLAlchemy model for storing extracted criteria from RFP documents

    Stores:
    - Eligibility criteria (text)
    - Evaluation criteria (JSON array of KPIs)
    - Score criteria (text)
    - Extraction status and errors

AI Context:
    Extraction is performed using Azure OpenAI after document upload.
    Results are stored here and displayed in the frontend.

Usage:
    from app.models.rfp_extraction import RFPExtraction, ExtractionStatus

    extraction = await db.execute(select(RFPExtraction).where(RFPExtraction.document_id == doc_id))
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, Text
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.db.base import Base


class ExtractionStatus(str, enum.Enum):
    """
    Extraction status for RFP documents

    PENDING: Document uploaded, waiting for extraction
    PROCESSING: Extraction in progress
    COMPLETED: Extraction successful
    FAILED: Extraction failed (will include error message)
    """
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class RFPExtraction(Base):
    """
    RFP Extraction model for storing extracted criteria at PROJECT level

    Fields:
    - id: Unique extraction identifier (UUID)
    - project_id: Project this extraction belongs to
    - extracted_data: JSON containing all extracted criteria
    - extraction_status: Current extraction status
    - extraction_error: Error message if extraction failed
    - extracted_at: When extraction completed
    - created_at, updated_at: Audit timestamps

    Relationships:
    - project: Project this extraction belongs to (one-to-one)

    Business Rules:
    - One extraction per project (combines all documents)
    - Extraction criteria are non-editable in frontend
    - If extraction fails, user is prompted to upload relevant document
    """

    __tablename__ = "rfp_extractions"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique extraction identifier"
    )

    # Project relationship (one-to-one)
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
        comment="Project this extraction belongs to"
    )

    # Extracted data as JSON
    extracted_data = Column(
        Text,
        nullable=True,
        comment="JSON containing eligibility, evaluation, and score criteria"
    )

    # Extraction status
    extraction_status = Column(
        String(50),
        nullable=False,
        default=ExtractionStatus.PENDING.value,
        index=True,
        comment="Extraction status: pending, processing, completed, failed"
    )
    extraction_error = Column(
        String(2000),
        nullable=True,
        comment="Error message if extraction failed"
    )
    extracted_at = Column(
        DateTime,
        nullable=True,
        comment="When extraction completed"
    )

    # Audit fields
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="Record creation timestamp"
    )
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        comment="Record last update timestamp"
    )

    # Relationships
    project = relationship(
        "Project",
        backref="extraction",
        foreign_keys=[project_id]
    )

    def __repr__(self):
        return f"<RFPExtraction(id={self.id}, project_id={self.project_id}, status={self.extraction_status})>"

    @property
    def is_complete(self) -> bool:
        """Check if extraction completed successfully"""
        return self.extraction_status == ExtractionStatus.COMPLETED.value

    @property
    def has_data(self) -> bool:
        """Check if extraction has data"""
        return bool(self.extracted_data)
