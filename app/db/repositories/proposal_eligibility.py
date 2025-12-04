"""
Proposal Eligibility Repository for RFP Evaluation Tool

Purpose:
    Database operations for eligibility tests and results

    Provides operations for:
    - Creating eligibility test runs
    - Storing per-criterion results
    - Retrieving test history
    - Querying latest test status

AI Context:
    Repository pattern separates database logic from business logic.
    Handles both test metadata and detailed per-criterion results.

Usage:
    from app.db.repositories.proposal_eligibility import ProposalEligibilityRepository

    repo = ProposalEligibilityRepository(db_session)
    test = await repo.create_test(project_id, proposal_id, user_id)
    await repo.add_result(test.id, criterion.id, passed=True, reasoning="...")
"""

import logging
import uuid
from typing import List, Optional
from datetime import datetime
from sqlalchemy import select, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.proposal_eligibility_test import ProposalEligibilityTest
from app.models.proposal_eligibility_result import ProposalEligibilityResult
from app.models.enums import EligibilityStatus

logger = logging.getLogger(__name__)


class ProposalEligibilityRepository:
    """
    Repository for proposal eligibility test database operations

    Methods:
        - create_test: Create new eligibility test
        - add_result: Add per-criterion result to test
        - add_results_bulk: Add multiple results at once
        - update_test_status: Update overall test status
        - get_test_by_id: Get test with results
        - get_latest_test_for_proposal: Get most recent test
        - list_tests_by_project: Get all tests for project
        - list_tests_by_vendor: Get all tests for vendor
    """

    def __init__(self, db: AsyncSession):
        """
        Initialize repository with database session

        Args:
            db: Async database session
        """
        self.db = db

    async def create_test(
        self,
        project_id: uuid.UUID,
        vendor_proposal_id: uuid.UUID,
        tested_by_user_id: Optional[uuid.UUID] = None,
        overall_status: str = EligibilityStatus.PENDING.value
    ) -> ProposalEligibilityTest:
        """
        Create new eligibility test run

        Args:
            project_id: Project UUID
            vendor_proposal_id: Vendor proposal being tested
            tested_by_user_id: User triggering the test
            overall_status: Initial status (default: PENDING)

        Returns:
            Created ProposalEligibilityTest instance
        """
        test = ProposalEligibilityTest(
            project_id=project_id,
            vendor_proposal_id=vendor_proposal_id,
            tested_by_user_id=tested_by_user_id,
            overall_status=overall_status,
            tested_at=datetime.utcnow()
        )

        self.db.add(test)
        await self.db.flush()
        await self.db.refresh(test)

        logger.info(
            f"Created eligibility test",
            extra={
                "test_id": str(test.id),
                "project_id": str(project_id),
                "proposal_id": str(vendor_proposal_id)
            }
        )

        return test

    async def add_result(
        self,
        test_id: uuid.UUID,
        criterion_id: uuid.UUID,
        passed: bool,
        ai_reasoning: str,
        confidence_score: Optional[float] = None
    ) -> ProposalEligibilityResult:
        """
        Add single criterion result to test

        Args:
            test_id: Eligibility test UUID
            criterion_id: Criterion being evaluated
            passed: Whether criterion passed
            ai_reasoning: AI explanation
            confidence_score: AI confidence (0.0 to 1.0)

        Returns:
            Created ProposalEligibilityResult instance
        """
        result = ProposalEligibilityResult(
            test_id=test_id,
            criterion_id=criterion_id,
            passed=passed,
            ai_reasoning=ai_reasoning,
            confidence_score=confidence_score
        )

        self.db.add(result)
        await self.db.flush()
        await self.db.refresh(result)

        return result

    async def add_results_bulk(
        self,
        test_id: uuid.UUID,
        results_data: List[dict]  # List of {criterion_id, passed, ai_reasoning, confidence_score}
    ) -> List[ProposalEligibilityResult]:
        """
        Add multiple criterion results at once

        Args:
            test_id: Eligibility test UUID
            results_data: List of result dicts

        Returns:
            List of created ProposalEligibilityResult instances
        """
        results = []

        for data in results_data:
            result = ProposalEligibilityResult(
                test_id=test_id,
                criterion_id=data["criterion_id"],
                passed=data["passed"],
                ai_reasoning=data["ai_reasoning"],
                confidence_score=data.get("confidence_score")
            )
            results.append(result)

        self.db.add_all(results)
        await self.db.flush()

        # Refresh all to get IDs
        for result in results:
            await self.db.refresh(result)

        logger.info(
            f"Added {len(results)} criterion results to test",
            extra={"test_id": str(test_id), "count": len(results)}
        )

        return results

    async def update_test_status(
        self,
        test_id: uuid.UUID,
        overall_status: str,
        error_message: Optional[str] = None
    ) -> ProposalEligibilityTest:
        """
        Update overall test status

        Args:
            test_id: Eligibility test UUID
            overall_status: New status (PASSED/FAILED/ERROR)
            error_message: Optional error details if status is ERROR

        Returns:
            Updated ProposalEligibilityTest instance
        """
        test = await self.get_test_by_id(test_id)

        if not test:
            raise ValueError(f"Test {test_id} not found")

        test.overall_status = overall_status
        test.error_message = error_message
        test.updated_at = datetime.utcnow()

        await self.db.flush()
        await self.db.refresh(test)

        logger.info(
            f"Updated eligibility test status",
            extra={
                "test_id": str(test_id),
                "status": overall_status,
                "has_error": error_message is not None
            }
        )

        return test

    async def get_test_by_id(
        self,
        test_id: uuid.UUID,
        include_results: bool = True
    ) -> Optional[ProposalEligibilityTest]:
        """
        Get eligibility test by ID

        Args:
            test_id: Test UUID
            include_results: If True, eagerly load results relationship

        Returns:
            ProposalEligibilityTest or None if not found
        """
        query = select(ProposalEligibilityTest).where(
            ProposalEligibilityTest.id == test_id
        )

        if include_results:
            query = query.options(selectinload(ProposalEligibilityTest.results))

        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def get_latest_test_for_proposal(
        self,
        vendor_proposal_id: uuid.UUID,
        include_results: bool = True
    ) -> Optional[ProposalEligibilityTest]:
        """
        Get most recent eligibility test for a proposal

        Args:
            vendor_proposal_id: Vendor proposal UUID
            include_results: If True, eagerly load results relationship

        Returns:
            Latest ProposalEligibilityTest or None if no tests exist
        """
        query = select(ProposalEligibilityTest).where(
            ProposalEligibilityTest.vendor_proposal_id == vendor_proposal_id
        ).order_by(desc(ProposalEligibilityTest.tested_at)).limit(1)

        if include_results:
            query = query.options(selectinload(ProposalEligibilityTest.results))

        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def list_tests_by_project(
        self,
        project_id: uuid.UUID,
        include_results: bool = False
    ) -> List[ProposalEligibilityTest]:
        """
        List all eligibility tests for a project

        Args:
            project_id: Project UUID
            include_results: If True, eagerly load results relationship

        Returns:
            List of ProposalEligibilityTest instances (ordered by tested_at DESC)
        """
        query = select(ProposalEligibilityTest).where(
            ProposalEligibilityTest.project_id == project_id
        ).order_by(desc(ProposalEligibilityTest.tested_at))

        if include_results:
            query = query.options(selectinload(ProposalEligibilityTest.results))

        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def list_tests_by_vendor_proposal(
        self,
        vendor_proposal_id: uuid.UUID,
        include_results: bool = False
    ) -> List[ProposalEligibilityTest]:
        """
        List all eligibility tests for a vendor proposal

        Args:
            vendor_proposal_id: Vendor proposal UUID
            include_results: If True, eagerly load results relationship

        Returns:
            List of ProposalEligibilityTest instances (ordered by tested_at DESC)
        """
        query = select(ProposalEligibilityTest).where(
            ProposalEligibilityTest.vendor_proposal_id == vendor_proposal_id
        ).order_by(desc(ProposalEligibilityTest.tested_at))

        if include_results:
            query = query.options(selectinload(ProposalEligibilityTest.results))

        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def count_tests_by_status(
        self,
        project_id: uuid.UUID,
        status: str
    ) -> int:
        """
        Count tests by status for a project

        Args:
            project_id: Project UUID
            status: Status to count (PASSED/FAILED/ERROR/PENDING)

        Returns:
            Count of tests with given status
        """
        result = await self.db.execute(
            select(ProposalEligibilityTest).where(
                and_(
                    ProposalEligibilityTest.project_id == project_id,
                    ProposalEligibilityTest.overall_status == status
                )
            )
        )
        tests = list(result.scalars().all())
        return len(tests)
