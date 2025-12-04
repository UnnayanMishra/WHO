"""
ProposalEligibilityTest Model for RFP Evaluation Tool

Purpose:
    Stores eligibility test runs for vendor proposals

    Each test run represents one execution of the eligibility evaluation
    for a vendor's proposal documents against project criteria.

AI Context:
    Created when PROJECT_MANAGER calls /run_eligibility_test/{project_id}/{vendor_id}
    Contains overall pass/fail status and links to detailed per-criterion results.
    Proposals can be re-tested if criteria change or proposals are updated.

Business Rules:
    - One test per proposal execution (can have multiple tests over time)
    - Latest test determines current eligibility_status on VendorProposal
    - overall_status is PASSED only if all mandatory criteria pass
    - ERROR status indicates technical failure (AI issues, parsing errors)

Usage:
    from app.models.proposal_eligibility_test import ProposalEligibilityTest
    from app.models.enums import EligibilityStatus

    test = ProposalEligibilityTest(
        project_id=project_id,
        vendor_proposal_id=proposal_id,
        overall_status=EligibilityStatus.PASSED,
        tested_by_user_id=current_user.id
    )
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, Text
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base
from app.models.enums import EligibilityStatus


class ProposalEligibilityTest(Base):
    """
    Proposal Eligibility Test Model

    Represents a single eligibility test execution for a vendor proposal.
    Contains overall test results and links to per-criterion details.

    Relationships:
        - project: Many tests belong to one Project
        - vendor_proposal: Many tests can be run on one VendorProposal
        - tested_by_user: References the User who triggered the test
        - results: One test has many ProposalEligibilityResult records (one per criterion)

    Fields:
        - overall_status: Final eligibility determination (PENDING/PASSED/FAILED/ERROR)
        - error_message: Technical error details if status is ERROR
        - tested_at: When test was executed
    """
    __tablename__ = "proposal_eligibility_tests"

    # Primary Key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        index=True,
        doc="Unique identifier for this test run"
    )

    # Foreign Keys
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Project this test belongs to"
    )

    vendor_proposal_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("vendor_proposals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Vendor proposal being tested"
    )

    tested_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="User who triggered the eligibility test (usually PROJECT_MANAGER)"
    )

    # Test Results
    overall_status = Column(
        String(50),
        nullable=False,
        default=EligibilityStatus.PENDING.value,
        doc="Overall eligibility test status: pending/passed/failed/error"
    )

    error_message = Column(
        Text,
        nullable=True,
        doc="Error details if overall_status is ERROR (AI failures, parsing errors, etc.)"
    )

    # Timing
    tested_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        index=True,
        doc="When test was executed"
    )

    # Audit Fields
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        doc="Record creation timestamp"
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        doc="Last update timestamp"
    )

    # Relationships
    project = relationship(
        "Project",
        back_populates="eligibility_tests"
    )

    vendor_proposal = relationship(
        "VendorProposal",
        back_populates="eligibility_tests",
        foreign_keys=[vendor_proposal_id]
    )

    tested_by_user = relationship(
        "User",
        foreign_keys=[tested_by_user_id]
    )

    results = relationship(
        "ProposalEligibilityResult",
        back_populates="test",
        cascade="all, delete-orphan",
        order_by="ProposalEligibilityResult.criterion_id"
    )

    def __repr__(self):
        return f"<ProposalEligibilityTest(id={self.id}, proposal_id={self.vendor_proposal_id}, status={self.overall_status})>"

    @property
    def is_complete(self) -> bool:
        """Check if test has completed (not pending)"""
        return self.overall_status != EligibilityStatus.PENDING.value

    @property
    def passed(self) -> bool:
        """Check if test passed"""
        return self.overall_status == EligibilityStatus.PASSED.value

    @property
    def failed(self) -> bool:
        """Check if test failed"""
        return self.overall_status == EligibilityStatus.FAILED.value

    @property
    def has_error(self) -> bool:
        """Check if test encountered an error"""
        return self.overall_status == EligibilityStatus.ERROR.value
