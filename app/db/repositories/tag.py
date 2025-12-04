"""
Tag Repository

Purpose:
    Database operations for tag management (User Story #05)

    Handles all CRUD operations for tags:
    - Create, read, update, delete tags
    - Get active tags for dropdown
    - Search tags by name (for autocomplete)
    - Check tag usage in proposals
    - Pagination and filtering

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.
    Follows the same pattern as EvaluationCriterionRepository and CategoryRepository.

Usage:
    from app.db.repositories.tag import TagRepository

    repo = TagRepository()
    tag = await repo.create(db, tag_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from typing import Optional, List, Tuple
from uuid import UUID
from datetime import datetime
import logging

from app.models.tag import Tag, vendor_proposal_tags

logger = logging.getLogger("rfp_tool.repository.tag")


class TagRepository:
    """
    Repository for tag database operations

    Methods:
    - create: Create new tag
    - get_by_id: Get tag by ID
    - get_by_name: Get tag by name (case-insensitive)
    - get_all: Get all tags with filtering and pagination
    - get_active_tags: Get active tags for dropdown
    - search_tags: Search tags by name (for autocomplete)
    - update: Update tag
    - delete: Soft delete tag
    - count_proposals_using_tag: Count proposals using this tag
    """

    async def create(
        self,
        db: AsyncSession,
        tag_data: dict
    ) -> Tag:
        """
        Create new tag

        Args:
            db: Database session
            tag_data: Tag fields (name, status, created_by_user_id)

        Returns:
            Created tag

        Raises:
            Exception: If database error occurs
        """
        try:
            tag = Tag(**tag_data)
            db.add(tag)
            await db.commit()
            await db.refresh(tag)

            logger.info(
                f"Tag created: {tag.name}",
                extra={
                    "tag_id": str(tag.id),
                    "tag_name": tag.name,
                    "status": tag.status
                }
            )

            return tag

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error creating tag: {str(e)}",
                extra={"tag_data": tag_data}
            )
            raise

    async def get_by_id(
        self,
        db: AsyncSession,
        tag_id: UUID,
        include_deleted: bool = False
    ) -> Optional[Tag]:
        """
        Get tag by ID (exclude soft deleted by default)

        Args:
            db: Database session
            tag_id: Tag UUID
            include_deleted: Whether to include soft-deleted tags

        Returns:
            Tag or None if not found
        """
        try:
            query = select(Tag).where(Tag.id == tag_id).execution_options(populate_existing=True)

            if not include_deleted:
                query = query.where(Tag.deleted_at.is_(None))

            result = await db.execute(query)
            tag = result.scalar_one_or_none()

            if tag:
                # Force load attributes to avoid lazy-loading issues
                _ = (tag.id, tag.name, tag.status)

            return tag

        except Exception as e:
            logger.error(
                f"Error getting tag by ID: {str(e)}",
                extra={"tag_id": str(tag_id)}
            )
            raise

    async def get_by_name(
        self,
        db: AsyncSession,
        name: str,
        exclude_id: Optional[UUID] = None
    ) -> Optional[Tag]:
        """
        Get tag by name (case-insensitive, exclude deleted)

        Args:
            db: Database session
            name: Tag name to search
            exclude_id: Optional tag ID to exclude (for update uniqueness check)

        Returns:
            Tag or None if not found
        """
        try:
            query = select(Tag).where(
                and_(
                    func.lower(Tag.name) == func.lower(name),
                    Tag.deleted_at.is_(None)
                )
            )

            if exclude_id:
                query = query.where(Tag.id != exclude_id)

            result = await db.execute(query)
            tag = result.scalar_one_or_none()

            return tag

        except Exception as e:
            logger.error(
                f"Error getting tag by name: {str(e)}",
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
    ) -> Tuple[List[Tag], int]:
        """
        Get all tags with filtering and pagination

        Args:
            db: Database session
            status: Filter by status (active/inactive)
            search: Search term for name
            skip: Number of records to skip (pagination)
            limit: Maximum number of records to return
            sort_by: Column to sort by
            sort_order: Sort order (asc/desc)

        Returns:
            Tuple of (list of tags, total count)
        """
        try:
            # Base query (exclude soft deleted)
            query = select(Tag).where(Tag.deleted_at.is_(None))

            # Apply status filter if provided
            if status:
                query = query.where(Tag.status == status)

            # Apply search filter
            if search:
                search_term = f"%{search}%"
                query = query.where(Tag.name.ilike(search_term))

            # Get total count before pagination
            count_query = select(func.count()).select_from(query.subquery())
            total_result = await db.execute(count_query)
            total = total_result.scalar() or 0

            # Apply sorting
            sort_column = getattr(Tag, sort_by, Tag.name)
            if sort_order.lower() == "desc":
                query = query.order_by(sort_column.desc())
            else:
                query = query.order_by(sort_column.asc())

            # Apply pagination
            query = query.offset(skip).limit(limit)

            # Execute query
            result = await db.execute(query)
            tags = list(result.scalars().all())

            logger.debug(
                f"Retrieved {len(tags)} tags out of {total} total",
                extra={
                    "status_filter": status,
                    "search": search,
                    "skip": skip,
                    "limit": limit
                }
            )

            return tags, total

        except Exception as e:
            logger.error(
                f"Error getting all tags: {str(e)}",
                extra={"status": status, "search": search}
            )
            raise

    async def get_active_tags(
        self,
        db: AsyncSession
    ) -> List[Tag]:
        """
        Get all ACTIVE tags only (for dropdown/autocomplete)

        Returns only ACTIVE tags, ordered by name

        Returns:
            List of active tags
        """
        try:
            query = select(Tag).where(
                and_(
                    Tag.status == "active",
                    Tag.deleted_at.is_(None)
                )
            ).order_by(Tag.name.asc())

            result = await db.execute(query)
            tags = list(result.scalars().all())

            logger.debug(f"Retrieved {len(tags)} active tags")

            return tags

        except Exception as e:
            logger.error(f"Error getting active tags: {str(e)}")
            raise

    async def search_tags(
        self,
        db: AsyncSession,
        search_term: str,
        limit: int = 10
    ) -> List[Tag]:
        """
        Search tags by name (for autocomplete)

        Args:
            db: Database session
            search_term: Search term (case-insensitive)
            limit: Maximum number of results

        Returns:
            List of matching active tags
        """
        try:
            search_pattern = f"%{search_term}%"
            query = select(Tag).where(
                and_(
                    Tag.name.ilike(search_pattern),
                    Tag.status == "active",
                    Tag.deleted_at.is_(None)
                )
            ).order_by(Tag.name.asc()).limit(limit)

            result = await db.execute(query)
            tags = list(result.scalars().all())

            logger.debug(
                f"Found {len(tags)} tags matching '{search_term}'",
                extra={"search_term": search_term, "results": len(tags)}
            )

            return tags

        except Exception as e:
            logger.error(
                f"Error searching tags: {str(e)}",
                extra={"search_term": search_term}
            )
            raise

    async def update(
        self,
        db: AsyncSession,
        tag_id: UUID,
        update_data: dict
    ) -> Optional[Tag]:
        """
        Update tag

        Args:
            db: Database session
            tag_id: Tag UUID
            update_data: Fields to update (name, status)

        Returns:
            Updated tag or None if not found
        """
        try:
            tag = await self.get_by_id(db, tag_id)
            if not tag:
                return None

            for key, value in update_data.items():
                setattr(tag, key, value)

            tag.updated_at = datetime.utcnow()
            await db.commit()
            await db.refresh(tag)

            logger.info(
                f"Tag updated: {tag.name}",
                extra={
                    "tag_id": str(tag.id),
                    "updated_fields": list(update_data.keys())
                }
            )

            return tag

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error updating tag: {str(e)}",
                extra={"tag_id": str(tag_id)}
            )
            raise

    async def delete(
        self,
        db: AsyncSession,
        tag_id: UUID
    ) -> bool:
        """
        Soft delete tag

        Args:
            db: Database session
            tag_id: Tag UUID

        Returns:
            True if deleted successfully

        Raises:
            Exception: If database error occurs
        """
        try:
            tag = await self.get_by_id(db, tag_id)
            if not tag:
                return False

            tag.deleted_at = datetime.utcnow()
            await db.commit()

            logger.info(
                f"Tag soft deleted: {tag.name}",
                extra={"tag_id": str(tag.id)}
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error deleting tag: {str(e)}",
                extra={"tag_id": str(tag_id)}
            )
            raise

    async def count_proposals_using_tag(
        self,
        db: AsyncSession,
        tag_id: UUID
    ) -> int:
        """
        Count proposals using this tag

        Used to prevent deletion of tags in use

        Args:
            db: Database session
            tag_id: Tag UUID

        Returns:
            Number of proposals using this tag
        """
        try:
            query = select(func.count()).select_from(vendor_proposal_tags).where(
                vendor_proposal_tags.c.tag_id == tag_id
            )

            result = await db.execute(query)
            count = result.scalar() or 0

            logger.debug(
                f"Tag {tag_id} is used by {count} proposals"
            )

            return count

        except Exception as e:
            logger.error(
                f"Error counting proposals for tag: {str(e)}",
                extra={"tag_id": str(tag_id)}
            )
            raise

