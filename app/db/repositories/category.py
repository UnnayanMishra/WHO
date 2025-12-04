"""
Category Repository

Purpose:
    Database operations for category management (User Story #03)

    Handles all CRUD operations for categories:
    - Create, read, update, delete categories
    - Get active categories for dropdown
    - Check category usage in projects
    - Search and pagination

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.

Usage:
    from app.db.repositories.category import CategoryRepository

    repo = CategoryRepository()
    category = await repo.create(db, category_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from sqlalchemy.orm import selectinload
from typing import Optional, List, Tuple
from uuid import UUID
from datetime import datetime
import logging

from app.models.category import Category
from app.models.project import Project

logger = logging.getLogger("rfp_tool.repository.category")


class CategoryRepository:
    """
    Repository for category database operations

    Methods:
    - create: Create new category
    - get_by_id: Get category by ID
    - get_by_name: Get category by name (case-insensitive)
    - get_all: Get all categories with filtering and pagination
    - update: Update category
    - delete: Soft delete category
    - count_active_projects: Count projects using this category
    - get_active_categories: Get active categories for dropdown
    """

    async def create(
        self,
        db: AsyncSession,
        category_data: dict
    ) -> Category:
        """
        Create new category

        Args:
            db: Database session
            category_data: Category fields (name, description, status, created_by_user_id)

        Returns:
            Created category

        Raises:
            Exception: If database error occurs
        """
        try:
            category = Category(**category_data)
            db.add(category)
            await db.commit()
            await db.refresh(category)

            logger.info(
                f"Category created: {category.name}",
                extra={
                    "category_id": str(category.id),
                    "category_name": category.name,
                    "status": category.status
                }
            )

            return category

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error creating category: {str(e)}",
                extra={"category_data": category_data}
            )
            raise

    async def get_by_id(
        self,
        db: AsyncSession,
        category_id: UUID,
        include_deleted: bool = False
    ) -> Optional[Category]:
        """
        Get category by ID (exclude soft deleted by default)

        Args:
            db: Database session
            category_id: Category UUID
            include_deleted: Whether to include soft-deleted categories

        Returns:
            Category or None if not found
        """
        try:
            # Query with execution options to avoid lazy-loading with SQL Server async driver
            query = select(Category).where(Category.id == category_id).execution_options(
                populate_existing=True
            )

            if not include_deleted:
                query = query.where(Category.deleted_at.is_(None))

            result = await db.execute(query)
            category = result.scalar_one_or_none()

            # If category exists, immediately access attributes to load them
            if category:
                # Force load attributes to avoid lazy-loading issues
                _ = (category.id, category.name, category.description, category.status)

            return category

        except Exception as e:
            logger.error(
                f"Error getting category by ID: {str(e)}",
                extra={"category_id": str(category_id)}
            )
            raise

    async def get_by_name(
        self,
        db: AsyncSession,
        name: str,
        exclude_id: Optional[UUID] = None
    ) -> Optional[Category]:
        """
        Get category by name (case-insensitive, exclude deleted)

        Args:
            db: Database session
            name: Category name to search
            exclude_id: Optional category ID to exclude (for update validation)

        Returns:
            Category or None if not found
        """
        try:
            query = select(Category).where(
                and_(
                    func.lower(Category.name) == name.lower(),
                    Category.deleted_at.is_(None)
                )
            )

            if exclude_id:
                query = query.where(Category.id != exclude_id)

            result = await db.execute(query)
            return result.scalar_one_or_none()

        except Exception as e:
            logger.error(
                f"Error getting category by name: {str(e)}",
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
    ) -> Tuple[List[Category], int]:
        """
        Get all categories with filtering, search, sorting, and pagination

        Used for: Management table (shows BOTH active and inactive)

        Args:
            db: Database session
            status: Filter by status ('active' or 'inactive'), None = all
            search: Search in name and description
            skip: Offset for pagination
            limit: Limit for pagination
            sort_by: Column to sort by ('name', 'status', 'created_at')
            sort_order: Sort order ('asc' or 'desc')

        Returns:
            Tuple of (list of categories, total count)
        """
        try:
            # Base query (exclude soft deleted)
            query = select(Category).where(Category.deleted_at.is_(None))

            # Apply status filter if provided
            if status:
                query = query.where(Category.status == status)

            # Apply search filter
            if search:
                search_term = f"%{search}%"
                query = query.where(
                    or_(
                        Category.name.ilike(search_term),
                        Category.description.ilike(search_term)
                    )
                )

            # Get total count before pagination
            count_query = select(func.count()).select_from(query.subquery())
            total_result = await db.execute(count_query)
            total = total_result.scalar() or 0

            # Apply sorting
            sort_column = getattr(Category, sort_by, Category.name)
            if sort_order.lower() == "desc":
                query = query.order_by(sort_column.desc())
            else:
                query = query.order_by(sort_column.asc())

            # Apply pagination
            query = query.offset(skip).limit(limit)

            # Execute query
            result = await db.execute(query)
            categories = list(result.scalars().all())

            logger.debug(
                f"Retrieved {len(categories)} categories out of {total} total",
                extra={
                    "status_filter": status,
                    "search": search,
                    "skip": skip,
                    "limit": limit
                }
            )

            return categories, total

        except Exception as e:
            logger.error(
                f"Error getting all categories: {str(e)}",
                extra={"status": status, "search": search}
            )
            raise

    async def get_active_categories(
        self,
        db: AsyncSession
    ) -> List[Category]:
        """
        Get all ACTIVE categories only (for project dropdown)

        Used for: Project creation/update dropdown
        Returns only ACTIVE categories, ordered by name

        Returns:
            List of active categories
        """
        try:
            query = select(Category).where(
                and_(
                    Category.status == "active",
                    Category.deleted_at.is_(None)
                )
            ).order_by(Category.name.asc())

            result = await db.execute(query)
            categories = list(result.scalars().all())

            logger.debug(
                f"Retrieved {len(categories)} active categories for dropdown"
            )

            return categories

        except Exception as e:
            logger.error(f"Error getting active categories: {str(e)}")
            raise

    async def update(
        self,
        db: AsyncSession,
        category_id: UUID,
        update_data: dict
    ) -> Optional[Category]:
        """
        Update category

        Args:
            db: Database session
            category_id: Category UUID
            update_data: Fields to update

        Returns:
            Updated category or None if not found
        """
        try:
            category = await self.get_by_id(db, category_id)
            if not category:
                return None

            for key, value in update_data.items():
                setattr(category, key, value)

            category.updated_at = datetime.utcnow()
            await db.commit()
            await db.refresh(category)

            logger.info(
                f"Category updated: {category.name}",
                extra={
                    "category_id": str(category.id),
                    "updated_fields": list(update_data.keys())
                }
            )

            return category

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error updating category: {str(e)}",
                extra={"category_id": str(category_id)}
            )
            raise

    async def delete(
        self,
        db: AsyncSession,
        category_id: UUID
    ) -> bool:
        """
        Soft delete category

        Args:
            db: Database session
            category_id: Category UUID

        Returns:
            True if deleted, False if not found
        """
        try:
            category = await self.get_by_id(db, category_id)
            if not category:
                return False

            category.deleted_at = datetime.utcnow()
            await db.commit()

            logger.info(
                f"Category soft deleted: {category.name}",
                extra={"category_id": str(category.id)}
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error deleting category: {str(e)}",
                extra={"category_id": str(category_id)}
            )
            raise

    async def count_active_projects(
        self,
        db: AsyncSession,
        category_id: UUID
    ) -> int:
        """
        Count active projects using this category

        Used to prevent deletion of categories in use

        Args:
            db: Database session
            category_id: Category UUID

        Returns:
            Number of active projects using this category
        """
        try:
            query = select(func.count(Project.id)).where(
                and_(
                    Project.category_id == category_id,
                    Project.deleted_at.is_(None)
                )
            )

            result = await db.execute(query)
            count = result.scalar() or 0

            logger.debug(
                f"Category {category_id} is used by {count} active projects"
            )

            return count

        except Exception as e:
            logger.error(
                f"Error counting projects for category: {str(e)}",
                extra={"category_id": str(category_id)}
            )
            raise
