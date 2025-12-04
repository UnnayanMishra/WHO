"""
Project Service

Purpose:
    Business logic for project management (User Story #03)

    Implements:
    - Project CRUD operations
    - Member management
    - Access control
    - Status lifecycle management
    - Validation rules

AI Context:
    Service layer sits between API endpoints and repository layer.
    Contains all business rules from User Story #03.

Usage:
    from app.services.project import ProjectService

    service = ProjectService()
    project = await service.create_project(db, data, current_user)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
import logging
import uuid

from app.db.repositories.project import ProjectRepository
from app.db.repositories.category import CategoryRepository
from app.models.user import User
from app.models.project import ProjectStatus, ProjectRole
from app.models.enums import CategoryStatus
from app.schemas.project import (
    ProjectCreate,
    ProjectUpdate,
    ProjectResponse,
    ProjectListItem,
    ProjectMemberCreate,
    ProjectMemberResponse,
    UserBasicInfo,
    PaginatedProjectResponse
)
from app.core.exceptions import (
    NotFoundException,
    ForbiddenException,
    BadRequestException
)

logger = logging.getLogger("rfp_tool.service.project")


class ProjectService:
    """
    Service for project business logic (User Story #03)

    Methods:
    - create_project: Create new project with members
    - get_project: Get single project (with access check)
    - list_projects: Get all projects (newest first)
    - update_project: Update project (with validation)
    - delete_project: Delete project (with status check)
    - _validate_members: Validate member emails exist
    - _sync_members: Add/update project members
    """

    def __init__(self):
        self.repo = ProjectRepository()

    async def _validate_members(
        self,
        db: AsyncSession,
        members: List[ProjectMemberCreate]
    ) -> List[dict]:
        """
        Validate all members exist and have appropriate roles (User Story #06)

        Business Rules:
        - All member emails must exist in system
        - PROJECT_MANAGER users must have rfp_manager role
        - PANEL_MEMBER users can have any role (no restriction)

        Args:
            db: Database session
            members: List of members to validate

        Returns:
            List of validated member data with user_ids

        Raises:
            BadRequestException: If validation fails
        """
        from app.models.user import UserRole

        validated_members = []
        
        for member in members:
            # Check if user exists
            user = await self.repo.get_user_by_email(db, member.email)
            if not user:
                raise BadRequestException(
                    f"User with email {member.email} not found. "
                    "Users must be registered in the system before assigning to projects."
                )

            # Access user attributes immediately to avoid greenlet issues
            user_role = user.role
            user_id = user.id

            # Validate PROJECT_MANAGER has rfp_manager role
            if member.project_role == ProjectRole.PROJECT_MANAGER:
                if user_role != UserRole.RFP_MANAGER.value:
                    raise BadRequestException(
                        f"User {member.email} does not have RFP Manager role. "
                        "Only users with RFP Manager role can be assigned as PROJECT_MANAGER."
                    )

            validated_members.append({
                'user_id': user_id,
                'project_role': member.project_role.value,
                'email': member.email
            })

        return validated_members

    async def _sync_members(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        new_members: List[ProjectMemberCreate],
        current_user: User
    ) -> None:
        """
        Sync project members (User Story #06)

        Removes all existing members and adds the new list.

        Args:
            db: Database session
            project_id: Project ID
            new_members: New list of members
            current_user: User making the change

        Raises:
            BadRequestException: If validation fails
        """
        # Validate all new members
        validated_members = await self._validate_members(db, new_members)

        # Get current members
        project = await self.repo.get_project_by_id(db, project_id)
        current_member_ids = {m.user_id for m in project.members}

        # Remove all current members
        for member in project.members:
            await self.repo.remove_member(db, project_id, member.user_id)

        # Add all new members
        for member_data in validated_members:
            await self.repo.add_member(
                db=db,
                project_id=project_id,
                user_id=member_data['user_id'],
                project_role=member_data['project_role'],
                added_by_user_id=current_user.id
            )

        logger.info(
            f"Project members synced successfully",
            extra={
                "project_id": str(project_id),
                "new_members_count": len(validated_members)
            }
        )

    async def create_project(
        self,
        db: AsyncSession,
        data: ProjectCreate,
        current_user: User
    ) -> ProjectResponse:
        """
        Create a new project (User Story #06)

        Business Rules:
        - Only ADMIN can create projects
        - Must have exactly ONE PROJECT_MANAGER
        - Can have multiple PANEL_MEMBERS
        - All member emails must exist in system
        - PROJECT_MANAGER users must have rfp_manager role
        - Default status is NEW

        Args:
            db: Database session
            data: Project creation data
            current_user: User creating the project (ADMIN)

        Returns:
            Created project

        Raises:
            BadRequestException: If validation fails
            ForbiddenException: If user not ADMIN
        """
        try:
            # Validate category exists and is active
            category_repo = CategoryRepository()
            category = await category_repo.get_by_id(db, data.category_id)

            if not category:
                raise BadRequestException(
                    "Category not found. Please create the category first using the Category Management page or contact your administrator."
                )

            # Access category attributes immediately to avoid greenlet issues with SQL Server
            category_status = category.status
            if category_status != CategoryStatus.ACTIVE.value:
                raise BadRequestException(
                    "Cannot create project with inactive category. Please select an active category."
                )

            # Validate all members exist and have appropriate roles (US06)
            validated_members = await self._validate_members(db, data.members)

            # Create project
            project = await self.repo.create_project(
                db=db,
                name=data.name,
                description=data.description,
                due_date=data.due_date,
                category_id=data.category_id,
                created_by_user_id=current_user.id
            )

            # Add all members to project (US06)
            for member_data in validated_members:
                await self.repo.add_member(
                    db=db,
                    project_id=project.id,
                    user_id=member_data['user_id'],
                    project_role=member_data['project_role'],
                    added_by_user_id=current_user.id
                )

            # Reload project with all relationships
            project = await self.repo.get_project_by_id(db, project.id)

            logger.info(
                f"Project created successfully",
                extra={
                    "project_id": str(project.id),
                    "created_by": str(current_user.id),
                    "members_count": len(validated_members)
                }
            )

            return await self._to_project_response(project)

        except (BadRequestException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                f"Error creating project",
                extra={
                    "error": str(e),
                    "user_id": str(current_user.id)
                }
            )
            raise BadRequestException(f"Failed to create project: {str(e)}")

    async def get_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        current_user: User
    ) -> ProjectResponse:
        """
        Get single project (User Story #03)

        Business Rules:
        - User must be member of project to view it

        Args:
            db: Database session
            project_id: Project ID
            current_user: Current user

        Returns:
            Project details

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If user not member
        """
        try:
            project = await self.repo.get_project_by_id(db, project_id)

            if not project:
                raise NotFoundException(f"Project not found")

            # Check access
            has_access = await self.repo.user_has_access(
                db=db,
                project_id=project_id,
                user_id=current_user.id
            )

            if not has_access:
                raise ForbiddenException("You do not have access to this project")

            return await self._to_project_response(project)

        except (NotFoundException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                f"Error getting project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise

    async def list_projects(
        self,
        db: AsyncSession,
        current_user: User
    ) -> List[ProjectListItem]:
        """
        List all projects (User Story #03)

        Returns all projects where user is a member, newest first.
        Per User Story #03: "Newly created projects tiles should appear at the top"

        Args:
            db: Database session
            current_user: Current user

        Returns:
            List of project tiles
        """
        try:
            # Get all projects (repository already sorts by created_at DESC)
            all_projects = await self.repo.get_all_projects(db)

            # Filter to projects user has access to
            result = []
            for project in all_projects:
                has_access = await self.repo.user_has_access(
                    db=db,
                    project_id=project.id,
                    user_id=current_user.id
                )

                if has_access:
                    # Get member count
                    members = await self.repo.get_project_members(db, project.id)
                    members_count = len(members)

                    result.append(
                        ProjectListItem(
                            id=project.id,
                            name=project.name,
                            description=project.description[:100] if project.description else None,
                            due_date=project.due_date,
                            category=project.category,
                            status=project.status,
                            members_count=members_count,
                            created_at=project.created_at
                        )
                    )

            return result

        except Exception as e:
            logger.error(
                f"Error listing projects",
                extra={
                    "error": str(e),
                    "user_id": str(current_user.id)
                }
            )
            raise

    async def list_projects_paginated(
        self,
        db: AsyncSession,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        search: Optional[str] = None,
        status: Optional[str] = None,
        category_id: Optional[uuid.UUID] = None,
        sort_by: str = "created_at",
        sort_order: str = "desc"
    ) -> PaginatedProjectResponse:
        """
        List projects with pagination and filtering (User Stories #04 and #05)

        Returns paginated projects with search and filter capabilities.

        Args:
            db: Database session
            current_user: Current user
            page: Page number (1-indexed, default: 1)
            page_size: Items per page (1-100, default: 20)
            search: Search term for name/description (case-insensitive)
            status: Filter by project status
            category_id: Filter by category ID
            sort_by: Field to sort by (created_at, name, due_date)
            sort_order: Sort order (asc or desc)

        Returns:
            PaginatedProjectResponse with items and metadata

        Business Rules:
            - ADMIN users see all projects
            - RFP_MANAGER and PANEL_MEMBER users only see projects they are members of
            - Search is case-insensitive
            - Default sort: newest first (created_at desc)
        """
        try:
            # Get paginated projects from repository
            projects, total_count = await self.repo.get_projects_paginated(
                db=db,
                user_id=current_user.id,
                user_role=current_user.role,
                page=page,
                page_size=page_size,
                search=search,
                status=status,
                category_id=category_id,
                sort_by=sort_by,
                sort_order=sort_order
            )

            # Convert to ProjectListItem
            items = []
            for project in projects:
                members_count = len(project.members)
                items.append(
                    ProjectListItem(
                        id=project.id,
                        name=project.name,
                        description=project.description[:100] if project.description else None,
                        due_date=project.due_date,
                        category=project.category,
                        status=project.status,
                        members_count=members_count,
                        created_at=project.created_at
                    )
                )

            # Calculate pagination metadata
            total_pages = (total_count + page_size - 1) // page_size  # Ceiling division
            has_next = page < total_pages
            has_prev = page > 1

            return PaginatedProjectResponse(
                items=items,
                page=page,
                page_size=page_size,
                total=total_count,
                total_pages=total_pages,
                has_next=has_next,
                has_prev=has_prev
            )

        except Exception as e:
            logger.error(
                "Error listing projects with pagination",
                extra={
                    "error": str(e),
                    "user_id": str(current_user.id),
                    "page": page,
                    "page_size": page_size
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to list projects: {str(e)}")

    async def update_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        data: ProjectUpdate,
        current_user: User
    ) -> ProjectResponse:
        """
        Update project (User Story #06)

        Business Rules:
        - User must be PROJECT_MANAGER on this project or be ADMIN
        - Cannot update if status = COMPLETED
        - Due date cannot be in past
        - If updating members, must have exactly ONE PROJECT_MANAGER

        Args:
            db: Database session
            project_id: Project ID
            data: Update data
            current_user: Current user

        Returns:
            Updated project

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If user not PROJECT_MANAGER or project completed
        """
        try:
            project = await self.repo.get_project_by_id(db, project_id)

            if not project:
                raise NotFoundException("Project not found")

            # Check if user is PROJECT_MANAGER or ADMIN (US06)
            user_role = await self.repo.get_user_role_in_project(
                db=db,
                project_id=project_id,
                user_id=current_user.id
            )

            from app.models.user import UserRole
            is_admin = current_user.role == UserRole.ADMIN.value
            is_project_manager = user_role == ProjectRole.PROJECT_MANAGER.value

            if not (is_admin or is_project_manager):
                raise ForbiddenException("Only project managers or admins can edit projects")

            # Check if project is editable (User Story #06: cannot edit if completed)
            if not project.is_editable:
                raise ForbiddenException("Cannot edit completed projects")

            # Validate category if being updated
            if data.category_id is not None:
                category_repo = CategoryRepository()
                category = await category_repo.get_by_id(db, data.category_id)

                if not category:
                    raise BadRequestException(
                        "Category not found. Please create the category first using the Category Management page or contact your administrator."
                    )

                # Access category attributes immediately to avoid greenlet issues with SQL Server
                category_status = category.status
                if category_status != CategoryStatus.ACTIVE.value:
                    raise BadRequestException(
                        "Cannot update to inactive category. Please select an active category."
                    )

            # Update project fields
            update_data = {}
            if data.name is not None:
                update_data['name'] = data.name
            if data.description is not None:
                update_data['description'] = data.description
            if data.due_date is not None:
                update_data['due_date'] = data.due_date
            if data.category_id is not None:
                update_data['category_id'] = data.category_id

            if update_data:
                project = await self.repo.update_project(
                    db=db,
                    project_id=project_id,
                    **update_data
                )

            # Update members if provided (US06)
            if data.members is not None:
                await self._sync_members(db, project_id, data.members, current_user)

            # Reload project
            project = await self.repo.get_project_by_id(db, project_id)

            logger.info(
                f"Project updated successfully",
                extra={
                    "project_id": str(project_id),
                    "updated_by": str(current_user.id),
                    "members_updated": data.members is not None
                }
            )

            return await self._to_project_response(project)

        except (NotFoundException, ForbiddenException, BadRequestException):
            raise
        except Exception as e:
            logger.error(
                f"Error updating project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise BadRequestException(f"Failed to update project: {str(e)}")

    async def delete_project(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        current_user: User
    ) -> None:
        """
        Delete project (User Story #03)

        Business Rules:
        - User must be PROJECT_MANAGER on this project
        - Can only delete if status = NEW
        - Soft delete (sets deleted_at)

        Args:
            db: Database session
            project_id: Project ID
            current_user: Current user

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If user not PROJECT_MANAGER or status != NEW
        """
        try:
            project = await self.repo.get_project_by_id(db, project_id)

            if not project:
                raise NotFoundException("Project not found")

            # Check if user is PROJECT_MANAGER
            user_role = await self.repo.get_user_role_in_project(
                db=db,
                project_id=project_id,
                user_id=current_user.id
            )

            if user_role != ProjectRole.PROJECT_MANAGER.value:
                raise ForbiddenException("Only project managers can delete projects")

            # Check if project is deletable (User Story #03: only if status = NEW)
            if not project.is_deletable:
                raise ForbiddenException(
                    "Cannot delete project in progress. Only projects with status 'NEW' can be deleted."
                )

            # Soft delete
            await self.repo.soft_delete_project(db, project_id)

            logger.info(
                f"Project deleted successfully",
                extra={
                    "project_id": str(project_id),
                    "deleted_by": str(current_user.id)
                }
            )

        except (NotFoundException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                f"Error deleting project",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                }
            )
            raise BadRequestException(f"Failed to delete project: {str(e)}")


    async def _to_project_response(self, project) -> ProjectResponse:
        """
        Convert project model to response schema

        Args:
            project: Project model with relationships loaded

        Returns:
            ProjectResponse schema
        """
        # Build members list
        members = []
        for member in project.members:
            members.append(
                ProjectMemberResponse(
                    id=member.id,
                    user_id=member.user_id,
                    email=member.user.email,
                    first_name=member.user.first_name,
                    last_name=member.user.last_name,
                    project_role=member.project_role,
                    added_at=member.added_at
                )
            )

        # Count documents (use documents relationship if loaded, otherwise 0)
        documents_count = len(project.documents) if hasattr(project, 'documents') and project.documents else 0

        return ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            due_date=project.due_date,
            category=project.category,
            status=project.status,
            created_by=UserBasicInfo(
                id=project.created_by.id,
                email=project.created_by.email,
                first_name=project.created_by.first_name,
                last_name=project.created_by.last_name
            ),
            members=members,
            documents_count=documents_count,
            created_at=project.created_at,
            updated_at=project.updated_at,
            is_deletable=project.is_deletable,
            is_editable=project.is_editable
        )
