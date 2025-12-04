"""
Evaluation Criterion Repository

Purpose:
    Database operations for evaluation criterion management (User Story #04)

    Handles all CRUD operations for evaluation criteria:
    - Create, read, update, delete criteria
    - Get active criteria for dropdown
    - Check criterion usage in projects
    - Search and pagination

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.
    Follows the same pattern as CategoryRepository for consistency.

Usage:
    from app.db.repositories.evaluation_criterion import EvaluationCriterionRepository

    repo = EvaluationCriterionRepository()
    criterion = await repo.create(db, criterion_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from typing import Optional, List, Tuple
from uuid import UUID
from datetime import datetime
import logging

from app.models.evaluation_criterion import EvaluationCriterion

logger = logging.getLogger("rfp_tool.repository.evaluation_criterion")


class EvaluationCriterionRepository:
    """
    Repository for evaluation criterion database operations

    Methods:
    - create: Create new criterion
    - get_by_id: Get criterion by ID
    - get_by_name: Get criterion by name (case-insensitive)
    - get_all: Get all criteria with filtering and pagination
    - update: Update criterion
    - delete: Soft delete criterion
    - count_active_projects_using_criterion: Count projects using this criterion
    - get_active_criteria: Get active criteria for dropdown
    """

    async def create(
        self,
        db: AsyncSession,
        criterion_data: dict
    ) -> EvaluationCriterion:
        """
        Create new evaluation criterion

        Args:
            db: Database session
            criterion_data: Criterion fields (name, system_prompt, status, created_by_user_id)

        Returns:
            Created criterion

        Raises:
            Exception: If database error occurs
        """
        try:
            criterion = EvaluationCriterion(**criterion_data)
            db.add(criterion)
            await db.commit()
            await db.refresh(criterion)

            logger.info(
                f"Evaluation criterion created: {criterion.name}",
                extra={
                    "criterion_id": str(criterion.id),
                    "criterion_name": criterion.name,
                    "status": criterion.status
                }
            )

            return criterion

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error creating evaluation criterion: {str(e)}",
                extra={"criterion_data": criterion_data}
            )
            raise

    async def get_by_id(
        self,
        db: AsyncSession,
        criterion_id: UUID,
        include_deleted: bool = False
    ) -> Optional[EvaluationCriterion]:
        """
        Get criterion by ID (exclude soft deleted by default)

        Args:
            db: Database session
            criterion_id: Criterion UUID
            include_deleted: Whether to include soft-deleted criteria

        Returns:
            EvaluationCriterion or None if not found
        """
        try:
            # Query with execution options to avoid lazy-loading with SQL Server async driver
            query = select(EvaluationCriterion).where(
                EvaluationCriterion.id == criterion_id
            ).execution_options(
                populate_existing=True
            )

            if not include_deleted:
                query = query.where(EvaluationCriterion.deleted_at.is_(None))

            result = await db.execute(query)
            criterion = result.scalar_one_or_none()

            # If criterion exists, immediately access attributes to load them
            if criterion:
                # Force load attributes to avoid lazy-loading issues
                _ = (criterion.id, criterion.name, criterion.system_prompt, criterion.status)

            return criterion

        except Exception as e:
            logger.error(
                f"Error getting criterion by ID: {str(e)}",
                extra={"criterion_id": str(criterion_id)}
            )
            raise

    async def get_by_name(
        self,
        db: AsyncSession,
        name: str,
        exclude_id: Optional[UUID] = None
    ) -> Optional[EvaluationCriterion]:
        """
        Get criterion by name (case-insensitive, exclude deleted)

        Args:
            db: Database session
            name: Criterion name to search
            exclude_id: Optional criterion ID to exclude (for update uniqueness check)

        Returns:
            EvaluationCriterion or None if not found
        """
        try:
            query = select(EvaluationCriterion).where(
                and_(
                    func.lower(EvaluationCriterion.name) == func.lower(name),
                    EvaluationCriterion.deleted_at.is_(None)
                )
            )

            if exclude_id:
                query = query.where(EvaluationCriterion.id != exclude_id)

            result = await db.execute(query)
            criterion = result.scalar_one_or_none()

            return criterion

        except Exception as e:
            logger.error(
                f"Error getting criterion by name: {str(e)}",
                extra={"name": name}
            )
            raise

    async def get_all(
        self,
        db: AsyncSession,
        status: Optional[str] = None,
        search: Optional[str] = None,
        skip: int = 0,
        limit: int = 100,
        sort_by: str = "name",
        sort_order: str = "asc"
    ) -> Tuple[List[EvaluationCriterion], int]:
        """
        Get all criteria with filtering and pagination

        Args:
            db: Database session
            status: Filter by status (active/inactive)
            search: Search term for name/system_prompt
            skip: Number of records to skip (pagination)
            limit: Maximum number of records to return
            sort_by: Column to sort by
            sort_order: Sort order (asc/desc)

        Returns:
            Tuple of (list of criteria, total count)
        """
        try:
            # Base query (exclude soft deleted)
            query = select(EvaluationCriterion).where(
                EvaluationCriterion.deleted_at.is_(None)
            )

            # Apply status filter if provided
            if status:
                query = query.where(EvaluationCriterion.status == status)

            # Apply search filter
            if search:
                search_term = f"%{search}%"
                query = query.where(
                    or_(
                        EvaluationCriterion.name.ilike(search_term),
                        EvaluationCriterion.system_prompt.ilike(search_term)
                    )
                )

            # Get total count before pagination
            count_query = select(func.count()).select_from(query.subquery())
            total_result = await db.execute(count_query)
            total = total_result.scalar() or 0

            # Apply sorting
            sort_column = getattr(EvaluationCriterion, sort_by, EvaluationCriterion.name)
            if sort_order.lower() == "desc":
                query = query.order_by(sort_column.desc())
            else:
                query = query.order_by(sort_column.asc())

            # Apply pagination
            query = query.offset(skip).limit(limit)

            # Execute query
            result = await db.execute(query)
            criteria = list(result.scalars().all())

            logger.debug(
                f"Retrieved {len(criteria)} criteria out of {total} total",
                extra={
                    "status_filter": status,
                    "search": search,
                    "skip": skip,
                    "limit": limit
                }
            )

            return criteria, total

        except Exception as e:
            logger.error(
                f"Error getting all criteria: {str(e)}",
                extra={"status": status, "search": search}
            )
            raise

    async def get_active_criteria(
        self,
        db: AsyncSession
    ) -> List[EvaluationCriterion]:
        """
        Get all ACTIVE criteria only (for project setup dropdown)

        Used for: Project setup - evaluation criteria selection
        Returns only ACTIVE criteria, ordered by name

        Returns:
            List of active evaluation criteria
        """
        try:
            query = select(EvaluationCriterion).where(
                and_(
                    EvaluationCriterion.status == "active",
                    EvaluationCriterion.deleted_at.is_(None)
                )
            ).order_by(EvaluationCriterion.name.asc())

            result = await db.execute(query)
            criteria = list(result.scalars().all())

            logger.debug(
                f"Retrieved {len(criteria)} active criteria for dropdown"
            )

            return criteria

        except Exception as e:
            logger.error(f"Error getting active criteria: {str(e)}")
            raise

    async def update(
        self,
        db: AsyncSession,
        criterion_id: UUID,
        update_data: dict
    ) -> Optional[EvaluationCriterion]:
        """
        Update evaluation criterion

        Args:
            db: Database session
            criterion_id: Criterion UUID
            update_data: Fields to update (name, system_prompt, status)

        Returns:
            Updated criterion or None if not found
        """
        try:
            criterion = await self.get_by_id(db, criterion_id)
            if not criterion:
                return None

            for key, value in update_data.items():
                setattr(criterion, key, value)

            criterion.updated_at = datetime.utcnow()
            await db.commit()
            await db.refresh(criterion)

            logger.info(
                f"Evaluation criterion updated: {criterion.name}",
                extra={
                    "criterion_id": str(criterion.id),
                    "updated_fields": list(update_data.keys())
                }
            )

            return criterion

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error updating criterion: {str(e)}",
                extra={"criterion_id": str(criterion_id)}
            )
            raise

    async def delete(
        self,
        db: AsyncSession,
        criterion_id: UUID
    ) -> bool:
        """
        Soft delete evaluation criterion

        Args:
            db: Database session
            criterion_id: Criterion UUID

        Returns:
            True if deleted successfully

        Raises:
            Exception: If database error occurs
        """
        try:
            criterion = await self.get_by_id(db, criterion_id)
            if not criterion:
                return False

            criterion.deleted_at = datetime.utcnow()
            await db.commit()

            logger.info(
                f"Evaluation criterion soft deleted: {criterion.name}",
                extra={"criterion_id": str(criterion.id)}
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error deleting criterion: {str(e)}",
                extra={"criterion_id": str(criterion_id)}
            )
            raise

    async def count_active_projects_using_criterion(
        self,
        db: AsyncSession,
        criterion_id: UUID
    ) -> int:
        """
        Count active projects using this evaluation criterion

        Used to prevent deletion of criteria in use

        Args:
            db: Database session
            criterion_id: Criterion UUID

        Returns:
            Number of active projects using this criterion

        Note:
            For MVP, returns 0 until project-criterion many-to-many relationship is implemented.
            Future enhancement: Query project_evaluation_criteria junction table.
        """
        try:
            # TODO: When projects start using criteria, implement this check:
            # query = select(func.count(ProjectCriterion.id)).where(
            #     and_(
            #         ProjectCriterion.criterion_id == criterion_id,
            #         ProjectCriterion.project.has(Project.deleted_at.is_(None))
            #     )
            # )

            # For now, return 0 until many-to-many table exists
            count = 0

            logger.debug(
                f"Criterion {criterion_id} is used by {count} active projects (check not yet implemented)"
            )

            return count

        except Exception as e:
            logger.error(
                f"Error counting projects for criterion: {str(e)}",
                extra={"criterion_id": str(criterion_id)}
            )
            raise
