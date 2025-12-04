"""
Project Member Repository

Purpose:
    Database operations for project membership management

    Handles:
    - Get membership (for access control)
    - Add/remove members
    - Update member roles

AI Context:
    Extracted from ProjectRepository for better separation of concerns.
    Used by RBAC dependencies to check project-level permissions.

Usage:
    from app.db.repositories.project_member import ProjectMemberRepository

    repo = ProjectMemberRepository()
    member = await repo.get_membership(db, project_id, user_id)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from sqlalchemy.orm import selectinload
from typing import Optional
import uuid
import logging

from app.models.project_member import ProjectMember
from app.models.user import User

logger = logging.getLogger("rfp_tool.repository.project_member")


class ProjectMemberRepository:
    """
    Repository for project membership operations

    Methods:
    - get_membership: Get user's membership in project
    - add_member: Add user to project
    - remove_member: Remove user from project
    - update_member_role: Change user's project role
    """

    async def get_membership(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID
    ) -> Optional[ProjectMember]:
        """
        Get user's membership in a project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID

        Returns:
            ProjectMember if user is a member, None otherwise

        Business Rules:
            - Returns None if user is not a member
            - Eager loads user relationship for convenience
        """
        try:
            result = await db.execute(
                select(ProjectMember)
                .options(selectinload(ProjectMember.user))
                .where(
                    and_(
                        ProjectMember.project_id == project_id,
                        ProjectMember.user_id == user_id
                    )
                )
            )
            member = result.scalar_one_or_none()

            if member:
                logger.debug(
                    "Membership found",
                    extra={
                        "project_id": str(project_id),
                        "user_id": str(user_id),
                        "role": member.project_role
                    }
                )
            else:
                logger.debug(
                    "Membership not found",
                    extra={
                        "project_id": str(project_id),
                        "user_id": str(user_id)
                    }
                )

            return member

        except Exception as e:
            logger.error(
                "Error retrieving membership",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "error": str(e)
                },
                exc_info=True
            )
            raise

    async def add_member(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID,
        project_role: str,
        added_by_user_id: uuid.UUID
    ) -> ProjectMember:
        """
        Add a user to a project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID to add
            project_role: Role in project (rfp_manager or panel_member)
            added_by_user_id: User who is adding this member

        Returns:
            Created ProjectMember

        Raises:
            Exception: If user already a member or database error
        """
        try:
            member = ProjectMember(
                id=uuid.uuid4(),
                project_id=project_id,
                user_id=user_id,
                project_role=project_role,
                added_by_user_id=added_by_user_id
            )

            db.add(member)
            await db.commit()
            await db.refresh(member)

            logger.info(
                "Member added to project",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "role": project_role,
                    "added_by": str(added_by_user_id)
                }
            )

            return member

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error adding member",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "error": str(e)
                },
                exc_info=True
            )
            raise

    async def remove_member(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID
    ) -> bool:
        """
        Remove a user from a project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID to remove

        Returns:
            True if member was removed, False if not found

        Business Rules:
            - Cannot remove project creator (enforced at service layer)
        """
        try:
            result = await db.execute(
                select(ProjectMember).where(
                    and_(
                        ProjectMember.project_id == project_id,
                        ProjectMember.user_id == user_id
                    )
                )
            )
            member = result.scalar_one_or_none()

            if not member:
                logger.warning(
                    "Attempted to remove non-existent member",
                    extra={
                        "project_id": str(project_id),
                        "user_id": str(user_id)
                    }
                )
                return False

            await db.delete(member)
            await db.commit()

            logger.info(
                "Member removed from project",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error removing member",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "error": str(e)
                },
                exc_info=True
            )
            raise

    async def update_member_role(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID,
        new_role: str
    ) -> Optional[ProjectMember]:
        """
        Update a member's project role

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID
            new_role: New project role (rfp_manager or panel_member)

        Returns:
            Updated ProjectMember or None if not found

        Business Rules:
            - Cannot change project creator's role (enforced at service layer)
        """
        try:
            result = await db.execute(
                select(ProjectMember).where(
                    and_(
                        ProjectMember.project_id == project_id,
                        ProjectMember.user_id == user_id
                    )
                )
            )
            member = result.scalar_one_or_none()

            if not member:
                logger.warning(
                    "Attempted to update role for non-existent member",
                    extra={
                        "project_id": str(project_id),
                        "user_id": str(user_id)
                    }
                )
                return None

            old_role = member.project_role
            member.project_role = new_role
            await db.commit()
            await db.refresh(member)

            logger.info(
                "Member role updated",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "old_role": old_role,
                    "new_role": new_role
                }
            )

            return member

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error updating member role",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "error": str(e)
                },
                exc_info=True
            )
            raise
