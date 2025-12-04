"""
Project API Endpoints

Purpose:
    Action-based API endpoints for project management (User Story #03)

    Implements:
    - POST /create_project - Create project (ADMIN only, assigns 1 RFP Manager)
    - GET /list_projects - List all projects (newest first)
    - GET /get_project/{id} - Get single project
    - PUT /update_project/{id} - Update project
    - DELETE /delete_project/{id} - Delete project

AI Context:
    This implements ONLY User Story #03 requirements.
    Uses action-based naming convention instead of RESTful routes.

Usage:
    Router is registered in app/main.py as /api/v1
"""

from fastapi import APIRouter, Depends, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
import uuid
import logging

from app.db.base import get_db
from app.core.dependencies import get_current_active_user, require_rfp_manager, require_admin
from app.models.user import User
from app.models.project import ProjectStatus
from app.services.project import ProjectService
from app.schemas.project import (
    ProjectCreate,
    ProjectUpdate,
    ProjectResponse,
    ProjectListItem,
    PaginatedProjectResponse
)

logger = logging.getLogger("rfp_tool.api.projects")

router = APIRouter()


@router.post(
    "/create_project",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create new project",
    description="Create a new RFP project. Only ADMIN can create projects and must assign ONE RFP Manager to the project."
)
async def create_project(
    data: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> ProjectResponse:
    """
    Create new project (User Story #03)

    Business Rules:
    - Only ADMIN can create projects
    - Must assign ONE RFP Manager to the project (required)
    - Assigned user must have rfp_manager role
    - Admin is NOT added as a project member
    - Only the assigned RFP Manager is added as PROJECT_MANAGER
    - Default status is NEW
    - Category must exist and be ACTIVE

    Args:
        data: Project creation data
        db: Database session
        current_user: Current authenticated user (must be ADMIN)

    Returns:
        Created project with all details
    """
    logger.info(
        f"Creating project",
        extra={
            "user_id": str(current_user.id),
            "project_name": data.name
        }
    )

    service = ProjectService()
    project = await service.create_project(db, data, current_user)

    logger.info(
        f"Project created successfully",
        extra={
            "project_id": str(project.id),
            "user_id": str(current_user.id)
        }
    )

    return project


@router.get(
    "/list_projects",
    response_model=PaginatedProjectResponse,
    summary="List projects with pagination and filters",
    description="Get paginated list of projects with search and filtering (User Stories #04 and #05)."
)
async def list_projects(
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page (max 100)"),
    search: Optional[str] = Query(None, description="Search in project name and description (case-insensitive)"),
    status: Optional[ProjectStatus] = Query(None, description="Filter by project status"),
    category_id: Optional[uuid.UUID] = Query(None, description="Filter by category ID"),
    sort_by: str = Query("created_at", description="Sort field: created_at, name, or due_date"),
    sort_order: str = Query("desc", regex="^(asc|desc)$", description="Sort order: asc or desc"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> PaginatedProjectResponse:
    """
    List projects with pagination and filtering (User Stories #04 and #05)

    Returns paginated projects with search and filter capabilities.

    Query Parameters:
        - page: Page number (1-indexed, default: 1)
        - page_size: Items per page (1-100, default: 20)
        - search: Case-insensitive search in name and description
        - status: Filter by project status (new, in_progress, completed)
        - category_id: Filter by category ID
        - sort_by: Sort field (created_at, name, due_date, default: created_at)
        - sort_order: Sort order (asc or desc, default: desc)

    Business Rules:
        - User only sees projects they are members of
        - Search is case-insensitive
        - Default sort: newest first (created_at desc)

    Args:
        page: Page number
        page_size: Items per page
        search: Search term
        status: Status filter
        category_id: Category ID filter
        sort_by: Sort field
        sort_order: Sort order
        db: Database session
        current_user: Current authenticated user

    Returns:
        PaginatedProjectResponse with items and metadata
    """
    logger.info(
        "Listing projects with pagination",
        extra={
            "user_id": str(current_user.id),
            "page": page,
            "page_size": page_size,
            "search": search,
            "status": status.value if status else None,
            "category_id": str(category_id) if category_id else None
        }
    )

    service = ProjectService()
    result = await service.list_projects_paginated(
        db=db,
        current_user=current_user,
        page=page,
        page_size=page_size,
        search=search,
        status=status.value if status else None,
        category_id=category_id,
        sort_by=sort_by,
        sort_order=sort_order
    )

    logger.info(
        "Projects listed with pagination",
        extra={
            "user_id": str(current_user.id),
            "page": page,
            "total": result.total,
            "returned_count": len(result.items)
        }
    )

    return result


@router.get(
    "/get_project/{project_id}",
    response_model=ProjectResponse,
    summary="Get project details",
    description="Get single project with full details. User must be a member of the project to view it."
)
async def get_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ProjectResponse:
    """
    Get single project (User Story #03)

    Business Rules:
    - User must be member of project to view it

    Args:
        project_id: Project ID
        db: Database session
        current_user: Current authenticated user

    Returns:
        Project details with members

    Raises:
        NotFoundException: If project not found
        ForbiddenException: If user not member
    """
    logger.info(
        f"Getting project",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    service = ProjectService()
    project = await service.get_project(db, project_id, current_user)

    logger.info(
        f"Project retrieved",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    return project


@router.put(
    "/update_project/{project_id}",
    response_model=ProjectResponse,
    summary="Update project",
    description="Update project details. Only PROJECT_MANAGERs can edit. Cannot edit if status=COMPLETED."
)
async def update_project(
    project_id: uuid.UUID,
    data: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ProjectResponse:
    """
    Update project (User Story #03)

    Business Rules:
    - User must be PROJECT_MANAGER on this project
    - Cannot update if status = COMPLETED
    - Due date cannot be in past

    Args:
        project_id: Project ID
        data: Update data
        db: Database session
        current_user: Current authenticated user

    Returns:
        Updated project

    Raises:
        NotFoundException: If project not found
        ForbiddenException: If user not PROJECT_MANAGER or project completed
    """
    logger.info(
        f"Updating project",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    service = ProjectService()
    project = await service.update_project(db, project_id, data, current_user)

    logger.info(
        f"Project updated",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    return project


@router.delete(
    "/delete_project/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete project",
    description="Delete project (soft delete). Only PROJECT_MANAGERs can delete. Can only delete if status=NEW."
)
async def delete_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> None:
    """
    Delete project (User Story #03)

    Business Rules:
    - User must be PROJECT_MANAGER on this project
    - Can only delete if status = NEW
    - Soft delete (sets deleted_at)

    Args:
        project_id: Project ID
        db: Database session
        current_user: Current authenticated user

    Raises:
        NotFoundException: If project not found
        ForbiddenException: If user not PROJECT_MANAGER or status != NEW
    """
    logger.info(
        f"Deleting project",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    service = ProjectService()
    await service.delete_project(db, project_id, current_user)

    logger.info(
        f"Project deleted",
        extra={
            "project_id": str(project_id),
            "user_id": str(current_user.id)
        }
    )

    return None
