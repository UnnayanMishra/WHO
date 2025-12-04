"""
EligibilityCriterion Model for RFP Evaluation Tool

Purpose:
    Stores AI-extracted eligibility criteria from RFP documents

    Each project's RFP documents are analyzed by AI to extract
    specific eligibility requirements that vendors must meet.

AI Context:
    Criteria are automatically extracted using Azure OpenAI from RFP DOCX files.
    PROJECT_MANAGER triggers extraction via /extract_criteria/{project_id} endpoint.
    Used for automated vendor proposal eligibility testing.

Business Rules:
    - Criteria are project-specific (multiple projects can have different criteria)
    - is_mandatory flag determines if failure blocks eligibility
    - Extracted from RFP documents, not manually entered
    - display_order controls presentation order in UI
    - Soft delete preserves historical test results

Usage:
    from app.models.eligibility_criterion import EligibilityCriterion

    criteria = await db.execute(
        select(EligibilityCriterion)
        .where(EligibilityCriterion.project_id == project_id)
        .where(EligibilityCriterion.deleted_at == None)
        .order_by(EligibilityCriterion.display_order)
    )
"""

from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Integer, Text
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class EligibilityCriterion(Base):
    """
    Eligibility Criterion Model

    Stores individual eligibility requirements extracted from RFP documents.
    Each criterion represents a specific requirement vendors must meet.

    Relationships:
        - project: Many criteria belong to one Project
        - extracted_from_document: References the RFPDocument this was extracted from
        - eligibility_results: Many ProposalEligibilityResult records reference this criterion

    Fields:
        - criterion_text: The actual requirement text (e.g., "Must have ISO 27001 certification")
        - is_mandatory: If True, failure means proposal is ineligible
        - display_order: Controls presentation order in UI (1, 2, 3, ...)
    """
    __tablename__ = "eligibility_criteria"

    # Primary Key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        index=True,
        doc="Unique identifier for this criterion"
    )

    # Foreign Keys
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Project this criterion belongs to"
    )

    extracted_from_document_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("rfp_documents.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="RFP document this criterion was extracted from (NULL if extracted from multiple docs)"
    )

    # Criterion Fields
    criterion_text = Column(
        Text,
        nullable=False,
        doc="The eligibility requirement text extracted from RFP"
    )

    is_mandatory = Column(
        Boolean,
        nullable=False,
        default=True,
        doc="If True, failing this criterion means proposal is ineligible"
    )

    display_order = Column(
        Integer,
        nullable=False,
        default=0,
        doc="Controls presentation order in UI (lower numbers first)"
    )

    # Audit Fields
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        doc="When criterion was extracted"
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        doc="Last update timestamp"
    )

    deleted_at = Column(
        DateTime,
        nullable=True,
        doc="Soft delete timestamp (NULL = not deleted)"
    )

    # Relationships
    project = relationship(
        "Project",
        back_populates="eligibility_criteria"
    )

    extracted_from_document = relationship(
        "RFPDocument",
        foreign_keys=[extracted_from_document_id]
    )

    eligibility_results = relationship(
        "ProposalEligibilityResult",
        back_populates="criterion",
        cascade="all, delete-orphan"
    )

    def __repr__(self):
        return f"<EligibilityCriterion(id={self.id}, project_id={self.project_id}, text='{self.criterion_text[:50]}...')>"
