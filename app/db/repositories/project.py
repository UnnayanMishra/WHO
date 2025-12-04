"""
Project Repository

Purpose:
    Database operations for projects and project members (User Story #03)

    Handles all CRUD operations and queries for:
    - Projects
    - Project members
    - Access control checks

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.

Usage:
    from app.db.repositories.project import ProjectRepository

    repo = ProjectRepository()
    project = await repo.create_project(db, project_data, user_id)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import datetime
import uuid
import logging

from app.models.project import Project, ProjectStatus
from app.models.project_member import ProjectMember
from app.models.user import User

logger = logging.getLogger("rfp_tool.repository.project")


class ProjectRepository:
    """
    Repository for project database operations

    Methods:
    - create_project: Create new project
    - get_project_by_id: Get single project with members
    - get_all_projects: Get all projects (newest first)
    - update_project: Update project fields
    - soft_delete_project: Mark project as deleted
    - add_member: Add user to project
    - remove_member: Remove user from project
    - get_project_members: Get all members of a project
    - user_has_access: Check if user is member
    - get_user_role_in_project: Get user's role in project
    """

    async def create_project(
        self,
        db: AsyncSession,
        name: str,
        description: str,
        due_date,
        category_id: uuid.UUID,
        created_by_user_id: uuid.UUID
    ) -> Project:
        """
        Create a new project

        Args:
            db: Database session
            name: Project name
            description: Project description
            due_date: Project deadline
            category_id: Category UUID
            created_by_user_id: User who is creating the project

        Returns:
            Created project

        Raises:
            Exception: If database error occurs
        """
        try:
            project = Project(
                id=uuid.uuid4(),
                name=name,
                description=description,
                due_date=due_date,
                category_id=category_id,
                status=ProjectStatus.NEW.value,
                created_by_user_id=created_by_user_id,
                created_at=datetime.utcnow(),
                updated_at=datetime.utcnow()
            )

            db.add(project)
            await db.commit()
            await db.refresh(project)

            logger.info(
                f"Project created",
                extra={
                    "project_id": str(project.id),
                    "project_name": project.name,
                    "created_by": str(created_by_user_id)
                }
            )

            return project

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error creating project",
                extra={
                    "error": str(e),
                    "project_name": name
                }
            )
            raise

    async def get_project_by_id(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> Optional[Project]:
        """
        Get project by ID with all relationships loaded

        Args:
            db: Database session
            project_id: Project ID
            include_deleted: Include soft-deleted projects

        Returns:
            Project or None if not found
        """
        try:
            query = select(Project).where(Project.id == project_id)

            if not include_deleted:
                query = query.where(Project.deleted_at.is_(None))

            # Load relationships (including documents to avoid lazy loading issues)
            query = query.options(
                selectinload(Project.created_by),
                selectinload(Project.category),
                selectinload(Project.members).selectinload(ProjectMember.user),
                selectinload(Project.documents)
            )

            result = await db.execute(query)
            project = result.scalar_one_or_none()

            return project

        except Exception as e:
            logger.error(
                f"Error getting project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise

    async def get_all_projects(
        self,
        db: AsyncSession
    ) -> List[Project]:
        """
        Get all projects (User Story #03)

        Returns all non-deleted projects, newest first.
        No pagination - returns all projects.

        Args:
            db: Database session

        Returns:
            List of projects ordered by created_at DESC (newest first)
        """
        try:
            query = (
                select(Project)
                .where(Project.deleted_at.is_(None))
                .options(
                    selectinload(Project.created_by),
                    selectinload(Project.category),
                    selectinload(Project.members),
                    selectinload(Project.documents)
                )
                .order_by(Project.created_at.desc())  # Newest first per User Story #03
            )

            result = await db.execute(query)
            projects = result.scalars().all()

            return list(projects)

        except Exception as e:
            logger.error(
                f"Error getting all projects",
                extra={"error": str(e)}
            )
            raise

    async def get_projects_paginated(
        self,
        db: AsyncSession,
        user_id: uuid.UUID,
        user_role: str,
        page: int = 1,
        page_size: int = 20,
        search: Optional[str] = None,
        status: Optional[str] = None,
        category_id: Optional[uuid.UUID] = None,
        sort_by: str = "created_at",
        sort_order: str = "desc"
    ) -> tuple[List[Project], int]:
        """
        Get paginated and filtered projects (User Stories #04 and #05)

        Returns projects that user has access to with pagination and filtering.

        Args:
            db: Database session
            user_id: Current user ID (for access control)
            user_role: Current user role (admin sees all, others see only their memberships)
            page: Page number (1-indexed)
            page_size: Items per page (1-100)
            search: Search term (case-insensitive, searches name and description)
            status: Filter by project status
            category_id: Filter by category ID
            sort_by: Field to sort by (created_at, name, due_date)
            sort_order: Sort order (asc or desc)

        Returns:
            Tuple of (projects_list, total_count)

        Business Rules:
            - ADMIN users see all projects
            - RFP_MANAGER and PANEL_MEMBER users only see projects they are members of
            - Search is case-insensitive across name and description
            - Soft-deleted projects are excluded
            - Default sort: newest first (created_at desc)
        """
        try:
            # Base query differs based on user role
            if user_role == "admin":
                # Admins see all projects (no membership filter)
                base_query = (
                    select(Project)
                    .where(Project.deleted_at.is_(None))
                )
            else:
                # Non-admins only see projects they are members of
                base_query = (
                    select(Project)
                    .join(ProjectMember, ProjectMember.project_id == Project.id)
                    .where(
                        and_(
                            Project.deleted_at.is_(None),
                            ProjectMember.user_id == user_id
                        )
                    )
                )

            # Apply search filter (case-insensitive)
            if search:
                search_pattern = f"%{search}%"
                base_query = base_query.where(
                    or_(
                        Project.name.ilike(search_pattern),
                        Project.description.ilike(search_pattern)
                    )
                )

            # Apply status filter
            if status:
                base_query = base_query.where(Project.status == status)

            # Apply category filter
            if category_id:
                base_query = base_query.where(Project.category_id == category_id)

            # Get total count
            count_query = select(func.count()).select_from(base_query.subquery())
            total_result = await db.execute(count_query)
            total_count = total_result.scalar_one()

            # Apply sorting
            sort_column = getattr(Project, sort_by, Project.created_at)
            if sort_order.lower() == "asc":
                base_query = base_query.order_by(sort_column.asc())
            else:
                base_query = base_query.order_by(sort_column.desc())

            # Apply pagination
            offset = (page - 1) * page_size
            base_query = base_query.offset(offset).limit(page_size)

            # Load relationships
            base_query = base_query.options(
                selectinload(Project.created_by),
                selectinload(Project.category),
                selectinload(Project.members),
                selectinload(Project.documents)
            )

            # Execute query
            result = await db.execute(base_query)
            projects = result.scalars().unique().all()

            logger.debug(
                "Projects retrieved with pagination",
                extra={
                    "user_id": str(user_id),
                    "page": page,
                    "page_size": page_size,
                    "total_count": total_count,
                    "returned_count": len(projects),
                    "search": search,
                    "status": status,
                    "category_id": str(category_id) if category_id else None
                }
            )

            return list(projects), total_count

        except Exception as e:
            logger.error(
                "Error getting paginated projects",
                extra={
                    "error": str(e),
                    "user_id": str(user_id),
                    "page": page,
                    "page_size": page_size
                },
                exc_info=True
            )
            raise

    async def update_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        **kwargs
    ) -> Optional[Project]:
        """
        Update project fields

        Args:
            db: Database session
            project_id: Project ID
            **kwargs: Fields to update (name, description, due_date, rfp_type)

        Returns:
            Updated project or None if not found
        """
        try:
            project = await self.get_project_by_id(db, project_id)

            if not project:
                return None

            # Update provided fields
            for key, value in kwargs.items():
                if hasattr(project, key) and value is not None:
                    setattr(project, key, value)

            project.updated_at = datetime.utcnow()

            await db.commit()
            await db.refresh(project)

            logger.info(
                f"Project updated",
                extra={
                    "project_id": str(project_id),
                    "updated_fields": list(kwargs.keys())
                }
            )

            return project

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error updating project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise

    async def soft_delete_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> bool:
        """
        Soft delete project (User Story #03)

        Sets deleted_at timestamp instead of actually deleting.

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            True if deleted, False if not found
        """
        try:
            project = await self.get_project_by_id(db, project_id)

            if not project:
                return False

            project.deleted_at = datetime.utcnow()

            await db.commit()

            logger.info(
                f"Project soft deleted",
                extra={"project_id": str(project_id)}
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error deleting project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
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
        Add member to project (User Story #03)

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID to add
            project_role: Role in project (rfp_manager or panel_member)
            added_by_user_id: User who is adding this member

        Returns:
            Created project member

        Raises:
            Exception: If user already member or database error
        """
        try:
            member = ProjectMember(
                id=uuid.uuid4(),
                project_id=project_id,
                user_id=user_id,
                project_role=project_role,
                added_by_user_id=added_by_user_id,
                added_at=datetime.utcnow()
            )

            db.add(member)
            await db.commit()
            await db.refresh(member)

            logger.info(
                f"Member added to project",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id),
                    "role": project_role
                }
            )

            return member

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error adding member",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )
            raise

    async def remove_member(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID
    ) -> bool:
        """
        Remove member from project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID to remove

        Returns:
            True if removed, False if not found
        """
        try:
            query = select(ProjectMember).where(
                and_(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == user_id
                )
            )

            result = await db.execute(query)
            member = result.scalar_one_or_none()

            if not member:
                return False

            await db.delete(member)
            await db.commit()

            logger.info(
                f"Member removed from project",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                f"Error removing member",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )
            raise

    async def get_project_members(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> List[ProjectMember]:
        """
        Get all members of a project

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            List of project members with user info loaded
        """
        try:
            query = (
                select(ProjectMember)
                .where(ProjectMember.project_id == project_id)
                .options(selectinload(ProjectMember.user))
                .order_by(ProjectMember.added_at.asc())
            )

            result = await db.execute(query)
            members = result.scalars().all()

            return list(members)

        except Exception as e:
            logger.error(
                f"Error getting project members",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise

    async def user_has_access(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID
    ) -> bool:
        """
        Check if user has access to project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID

        Returns:
            True if user is member, False otherwise
        """
        try:
            query = select(ProjectMember).where(
                and_(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == user_id
                )
            )

            result = await db.execute(query)
            member = result.scalar_one_or_none()

            return member is not None

        except Exception as e:
            logger.error(
                f"Error checking user access",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )
            raise

    async def get_user_role_in_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        user_id: uuid.UUID
    ) -> Optional[str]:
        """
        Get user's role in project

        Args:
            db: Database session
            project_id: Project ID
            user_id: User ID

        Returns:
            Role string (rfp_manager or panel_member) or None if not member
        """
        try:
            query = select(ProjectMember.project_role).where(
                and_(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == user_id
                )
            )

            result = await db.execute(query)
            role = result.scalar_one_or_none()

            return role

        except Exception as e:
            logger.error(
                f"Error getting user role",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "user_id": str(user_id)
                }
            )
            raise

    async def get_user_by_email(
        self,
        db: AsyncSession,
        email: str
    ) -> Optional[User]:
        """
        Get user by email

        Helper method for member management.

        Args:
            db: Database session
            email: User email

        Returns:
            User or None if not found
        """
        try:
            # Query with execution options to avoid lazy-loading with SQL Server async driver
            query = select(User).where(User.email == email).execution_options(
                populate_existing=True
            )
            result = await db.execute(query)
            user = result.scalar_one_or_none()

            # If user exists, immediately access attributes to load them
            if user:
                # Force load attributes to avoid lazy-loading issues
                _ = (user.id, user.email, user.role, user.first_name, user.last_name)

            return user

        except Exception as e:
            logger.error(
                f"Error getting user by email",
                extra={
                    "error": str(e),
                    "email": email
                }
            )
            raise
