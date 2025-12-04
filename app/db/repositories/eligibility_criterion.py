"""
Eligibility Criterion Repository for RFP Evaluation Tool

Purpose:
    Database operations for eligibility criteria

    Provides CRUD operations and queries for:
    - Creating AI-extracted criteria
    - Retrieving project criteria
    - Managing criterion lifecycle

AI Context:
    Repository pattern separates database logic from business logic.
    All database operations go through this repository.

Usage:
    from app.db.repositories.eligibility_criterion import EligibilityCriterionRepository

    repo = EligibilityCriterionRepository(db_session)
    criteria = await repo.list_by_project(project_id)
"""

import logging
import uuid
from typing import List, Optional
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.eligibility_criterion import EligibilityCriterion

logger = logging.getLogger(__name__)


class EligibilityCriterionRepository:
    """
    Repository for eligibility criterion database operations

    Methods:
        - create: Create new criterion
        - create_bulk: Create multiple criteria at once
        - get_by_id: Get criterion by ID
        - list_by_project: Get all criteria for a project
        - list_active_by_project: Get non-deleted criteria for a project
        - delete: Soft delete criterion
        - delete_all_for_project: Soft delete all project criteria
    """

    def __init__(self, db: AsyncSession):
        """
        Initialize repository with database session

        Args:
            db: Async database session
        """
        self.db = db

    async def create(
        self,
        project_id: uuid.UUID,
        criterion_text: str,
        is_mandatory: bool = True,
        display_order: int = 0,
        extracted_from_document_id: Optional[uuid.UUID] = None
    ) -> EligibilityCriterion:
        """
        Create new eligibility criterion

        Args:
            project_id: Project this criterion belongs to
            criterion_text: The requirement text
            is_mandatory: Whether this is a mandatory requirement
            display_order: Display order in UI
            extracted_from_document_id: Optional RFP document source

        Returns:
            Created EligibilityCriterion instance
        """
        criterion = EligibilityCriterion(
            project_id=project_id,
            criterion_text=criterion_text,
            is_mandatory=is_mandatory,
            display_order=display_order,
            extracted_from_document_id=extracted_from_document_id
        )

        self.db.add(criterion)
        await self.db.flush()
        await self.db.refresh(criterion)

        logger.info(
            f"Created eligibility criterion",
            extra={
                "criterion_id": str(criterion.id),
                "project_id": str(project_id),
                "is_mandatory": is_mandatory
            }
        )

        return criterion

    async def create_bulk(
        self,
        project_id: uuid.UUID,
        criteria_data: List[dict],  # List of {criterion_text, is_mandatory, display_order}
        extracted_from_document_id: Optional[uuid.UUID] = None
    ) -> List[EligibilityCriterion]:
        """
        Create multiple eligibility criteria at once

        Args:
            project_id: Project these criteria belong to
            criteria_data: List of dicts with criterion_text, is_mandatory, display_order
            extracted_from_document_id: Optional RFP document source

        Returns:
            List of created EligibilityCriterion instances
        """
        criteria = []

        for data in criteria_data:
            criterion = EligibilityCriterion(
                project_id=project_id,
                criterion_text=data["criterion_text"],
                is_mandatory=data.get("is_mandatory", True),
                display_order=data.get("display_order", 0),
                extracted_from_document_id=extracted_from_document_id
            )
            criteria.append(criterion)

        self.db.add_all(criteria)
        await self.db.flush()

        # Refresh all to get IDs and timestamps
        for criterion in criteria:
            await self.db.refresh(criterion)

        logger.info(
            f"Created {len(criteria)} eligibility criteria in bulk",
            extra={
                "project_id": str(project_id),
                "count": len(criteria)
            }
        )

        return criteria

    async def get_by_id(
        self,
        criterion_id: uuid.UUID
    ) -> Optional[EligibilityCriterion]:
        """
        Get criterion by ID

        Args:
            criterion_id: Criterion UUID

        Returns:
            EligibilityCriterion or None if not found
        """
        result = await self.db.execute(
            select(EligibilityCriterion)
            .where(
                and_(
                    EligibilityCriterion.id == criterion_id,
                    EligibilityCriterion.deleted_at.is_(None)
                )
            )
        )

        return result.scalar_one_or_none()

    async def list_by_project(
        self,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> List[EligibilityCriterion]:
        """
        List all criteria for a project

        Args:
            project_id: Project UUID
            include_deleted: If True, include soft-deleted criteria

        Returns:
            List of EligibilityCriterion instances (ordered by display_order)
        """
        query = select(EligibilityCriterion).where(
            EligibilityCriterion.project_id == project_id
        )

        if not include_deleted:
            query = query.where(EligibilityCriterion.deleted_at.is_(None))

        query = query.order_by(EligibilityCriterion.display_order)

        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def list_active_by_project(
        self,
        project_id: uuid.UUID
    ) -> List[EligibilityCriterion]:
        """
        List active (non-deleted) criteria for a project

        Args:
            project_id: Project UUID

        Returns:
            List of active EligibilityCriterion instances (ordered by display_order)
        """
        return await self.list_by_project(project_id, include_deleted=False)

    async def count_by_project(
        self,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> int:
        """
        Count criteria for a project

        Args:
            project_id: Project UUID
            include_deleted: If True, include soft-deleted criteria

        Returns:
            Count of criteria
        """
        criteria = await self.list_by_project(project_id, include_deleted)
        return len(criteria)

    async def delete(
        self,
        criterion_id: uuid.UUID
    ) -> bool:
        """
        Soft delete criterion

        Args:
            criterion_id: Criterion UUID

        Returns:
            True if deleted, False if not found
        """
        criterion = await self.get_by_id(criterion_id)

        if not criterion:
            return False

        from datetime import datetime
        criterion.deleted_at = datetime.utcnow()

        await self.db.flush()

        logger.info(
            f"Soft deleted eligibility criterion",
            extra={"criterion_id": str(criterion_id)}
        )

        return True

    async def delete_all_for_project(
        self,
        project_id: uuid.UUID
    ) -> int:
        """
        Soft delete all criteria for a project

        Useful when re-extracting criteria from updated RFP documents.

        Args:
            project_id: Project UUID

        Returns:
            Number of criteria deleted
        """
        criteria = await self.list_active_by_project(project_id)

        from datetime import datetime
        count = 0

        for criterion in criteria:
            criterion.deleted_at = datetime.utcnow()
            count += 1

        await self.db.flush()

        logger.info(
            f"Soft deleted all eligibility criteria for project",
            extra={"project_id": str(project_id), "count": count}
        )

        return count
