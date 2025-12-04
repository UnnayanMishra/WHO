"""
ProposalEligibilityResult Model for RFP Evaluation Tool

Purpose:
    Stores per-criterion eligibility test results for vendor proposals

    Each result represents AI evaluation of one vendor proposal
    against one specific eligibility criterion.

AI Context:
    Created during eligibility test execution when Azure OpenAI evaluates
    proposal content against each extracted criterion from RFP.
    Contains AI-generated reasoning and confidence scoring.

Business Rules:
    - One result per (test, criterion) combination
    - passed=False for mandatory criteria triggers overall FAILED status
    - ai_reasoning explains why criterion passed or failed
    - confidence_score indicates AI certainty (0.0 to 1.0)

Usage:
    from app.models.proposal_eligibility_result import ProposalEligibilityResult

    result = ProposalEligibilityResult(
        test_id=test.id,
        criterion_id=criterion.id,
        passed=True,
        ai_reasoning="Proposal explicitly states ISO 27001 certification number...",
        confidence_score=0.95
    )
"""

from sqlalchemy import Column, Boolean, DateTime, ForeignKey, Text, Float
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class ProposalEligibilityResult(Base):
    """
    Proposal Eligibility Result Model

    Stores AI evaluation result for one criterion in an eligibility test.
    Links test execution to specific criterion with pass/fail determination.

    Relationships:
        - test: Many results belong to one ProposalEligibilityTest
        - criterion: Many results reference one EligibilityCriterion

    Fields:
        - passed: Boolean pass/fail for this criterion
        - ai_reasoning: AI-generated explanation of decision
        - confidence_score: AI confidence level (0.0 = uncertain, 1.0 = certain)
    """
    __tablename__ = "proposal_eligibility_results"

    # Primary Key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        index=True,
        doc="Unique identifier for this result"
    )

    # Foreign Keys
    test_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("proposal_eligibility_tests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Eligibility test this result belongs to"
    )

    criterion_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("eligibility_criteria.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Eligibility criterion being evaluated"
    )

    # Result Fields
    passed = Column(
        Boolean,
        nullable=False,
        doc="Whether proposal passed this specific criterion"
    )

    ai_reasoning = Column(
        Text,
        nullable=False,
        doc="AI-generated explanation of why criterion passed or failed"
    )

    confidence_score = Column(
        Float,
        nullable=True,
        doc="AI confidence level in the decision (0.0 to 1.0)"
    )

    # Audit Fields
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        doc="When result was created"
    )

    # Relationships
    test = relationship(
        "ProposalEligibilityTest",
        back_populates="results"
    )

    criterion = relationship(
        "EligibilityCriterion",
        back_populates="eligibility_results"
    )

    def __repr__(self):
        status = "PASS" if self.passed else "FAIL"
        return f"<ProposalEligibilityResult(id={self.id}, criterion_id={self.criterion_id}, status={status})>"

    @property
    def is_high_confidence(self) -> bool:
        """Check if AI confidence is high (>= 0.8)"""
        return self.confidence_score is not None and self.confidence_score >= 0.8

    @property
    def is_low_confidence(self) -> bool:
        """Check if AI confidence is low (< 0.6)"""
        return self.confidence_score is not None and self.confidence_score < 0.6
