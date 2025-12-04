"""
Evaluation Criteria API Endpoints (User Story #04)

Purpose:
    REST API endpoints for evaluation criteria management

Endpoints:
    POST   /api/v1/evaluation-criteria              - Create criterion (ADMIN only)
    GET    /api/v1/evaluation-criteria              - List criteria with filters (use status=active for dropdown)
    GET    /api/v1/evaluation-criteria/{id}         - Get criterion by ID
    PATCH  /api/v1/evaluation-criteria/{id}         - Update criterion name/prompt (ADMIN)
    PATCH  /api/v1/evaluation-criteria/{id}/status  - Activate/Deactivate (ADMIN)
    DELETE /api/v1/evaluation-criteria/{id}         - Delete criterion (ADMIN)

Business Rules:
    - Criterion names must be unique (case-insensitive)
    - Only ADMIN can create/update/delete criteria
    - INACTIVE criteria remain linked to existing projects
    - INACTIVE criteria don't appear in project setup dropdown (use status=active filter)
    - Cannot delete criterion if linked to any active project
"""

from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_active_user, require_admin
from app.models.user import User
from app.schemas.evaluation_criterion import (
    CriterionCreate,
    CriterionUpdate,
    CriterionStatusUpdate,
    CriterionResponse,
    CriterionListResponse,
    CriterionStatus
)
from app.db.repositories.evaluation_criterion import EvaluationCriterionRepository

router = APIRouter(prefix="/evaluation-criteria", tags=["evaluation_criteria"])


@router.post(
    "",
    response_model=CriterionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Evaluation Criterion"
)
async def create_criterion(
    criterion_data: CriterionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CriterionResponse:
    """
    Create new evaluation criterion (Super Admin only)

    Business Rules:
    - Criterion name must be unique (case-insensitive)
    - Name must be 3-200 characters
    - System prompt must be 10-5000 characters
    - Created with ACTIVE status by default
    - Only ADMIN can create criteria

    Returns:
        CriterionResponse: Created criterion with all fields
    """
    repo = EvaluationCriterionRepository()

    # Check for duplicate name (case-insensitive)
    existing = await repo.get_by_name(db, criterion_data.name)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Evaluation criterion with name '{criterion_data.name}' already exists"
        )

    # Create criterion
    criterion = await repo.create(db, {
        "name": criterion_data.name,
        "system_prompt": criterion_data.system_prompt,
        "status": CriterionStatus.ACTIVE.value,
        "created_by_user_id": current_user.id
    })

    return CriterionResponse.model_validate(criterion)


@router.get(
    "",
    response_model=CriterionListResponse,
    summary="List All Evaluation Criteria"
)
async def list_criteria(
    status: Optional[CriterionStatus] = Query(
        None,
        description="Filter by status (active/inactive). Omit to show all."
    ),
    search: Optional[str] = Query(
        None,
        description="Search by name or system prompt"
    ),
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    sort_by: str = Query(
        "name",
        description="Sort by field (name, status, created_at)"
    ),
    sort_order: str = Query(
        "asc",
        description="Sort order (asc, desc)"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CriterionListResponse:
    """
    List all evaluation criteria with pagination and filtering

    Used for:
    - Evaluation Criteria Management Table (shows ALL criteria when no status filter)
    - Project setup dropdown (use status=active to get only active criteria)

    Features:
    - Pagination support
    - Filter by status (optional) - Use status=active for project dropdowns
    - Search by name/system_prompt
    - Sort by name, status, or created_at
    - Includes active_projects_count for each criterion

    Examples:
    - Get all criteria: /api/v1/evaluation-criteria
    - Get active only (for dropdown): /api/v1/evaluation-criteria?status=active&page_size=100
    - Search criteria: /api/v1/evaluation-criteria?search=technical

    Available to all authenticated users.
    """
    repo = EvaluationCriterionRepository()

    skip = (page - 1) * page_size
    criteria, total = await repo.get_all(
        db,
        status=status.value if status else None,
        search=search,
        skip=skip,
        limit=page_size,
        sort_by=sort_by,
        sort_order=sort_order
    )

    # Add active projects count for each criterion
    criterion_responses = []
    for criterion in criteria:
        projects_count = await repo.count_active_projects_using_criterion(db, criterion.id)
        criterion_dict = {
            "id": criterion.id,
            "name": criterion.name,
            "system_prompt": criterion.system_prompt,
            "status": criterion.status,
            "created_by_user_id": criterion.created_by_user_id,
            "created_at": criterion.created_at,
            "updated_at": criterion.updated_at,
            "deleted_at": criterion.deleted_at,
            "active_projects_count": projects_count
        }
        criterion_responses.append(CriterionResponse(**criterion_dict))

    return CriterionListResponse(
        criteria=criterion_responses,
        total=total,
        page=page,
        page_size=page_size
    )


@router.get(
    "/{criterion_id}",
    response_model=CriterionResponse,
    summary="Get Evaluation Criterion by ID"
)
async def get_criterion(
    criterion_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CriterionResponse:
    """
    Get evaluation criterion by ID with active projects count

    Returns:
        CriterionResponse: Criterion details with active_projects_count
    """
    repo = EvaluationCriterionRepository()
    criterion = await repo.get_by_id(db, criterion_id)

    if not criterion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evaluation criterion not found"
        )

    # Add active projects count
    projects_count = await repo.count_active_projects_using_criterion(db, criterion.id)
    criterion_dict = {
        "id": criterion.id,
        "name": criterion.name,
        "system_prompt": criterion.system_prompt,
        "status": criterion.status,
        "created_by_user_id": criterion.created_by_user_id,
        "created_at": criterion.created_at,
        "updated_at": criterion.updated_at,
        "deleted_at": criterion.deleted_at,
        "active_projects_count": projects_count
    }

    return CriterionResponse(**criterion_dict)


@router.patch(
    "/{criterion_id}",
    response_model=CriterionResponse,
    summary="Update Evaluation Criterion"
)
async def update_criterion(
    criterion_id: UUID,
    update_data: CriterionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CriterionResponse:
    """
    Update evaluation criterion details (Super Admin only)

    Can update: name, system_prompt
    Cannot update: status (use separate endpoint)

    Business Rules:
    - Criterion name must remain unique (case-insensitive)
    - Only ADMIN can update criteria
    """
    repo = EvaluationCriterionRepository()

    # Check criterion exists
    criterion = await repo.get_by_id(db, criterion_id)
    if not criterion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evaluation criterion not found"
        )

    # Check for duplicate name if changing name
    if update_data.name and update_data.name.lower() != criterion.name.lower():
        existing = await repo.get_by_name(db, update_data.name, exclude_id=criterion_id)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Evaluation criterion with name '{update_data.name}' already exists"
            )

    # Update criterion
    update_dict = update_data.model_dump(exclude_unset=True)
    updated_criterion = await repo.update(db, criterion_id, update_dict)

    return CriterionResponse.model_validate(updated_criterion)


@router.patch(
    "/{criterion_id}/status",
    response_model=CriterionResponse,
    summary="Activate/Deactivate Evaluation Criterion"
)
async def update_criterion_status(
    criterion_id: UUID,
    status_update: CriterionStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CriterionResponse:
    """
    Activate or deactivate evaluation criterion (Super Admin only)

    Business Rules:
    - INACTIVE criteria remain linked to existing projects
    - INACTIVE criteria do NOT appear in project setup dropdown
    - Can reactivate at any time
    - System displays confirmation prompt (handled by frontend)
    """
    repo = EvaluationCriterionRepository()

    criterion = await repo.get_by_id(db, criterion_id)
    if not criterion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evaluation criterion not found"
        )

    updated_criterion = await repo.update(
        db,
        criterion_id,
        {"status": status_update.status.value}
    )

    return CriterionResponse.model_validate(updated_criterion)


@router.delete(
    "/{criterion_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete Evaluation Criterion"
)
async def delete_criterion(
    criterion_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> None:
    """
    Delete evaluation criterion (Super Admin only)

    Business Rules:
    - Cannot delete if linked to any active project
    - Soft delete (sets deleted_at timestamp)
    - Confirmation prompt displayed (handled by frontend)
    - Success message shown after deletion (handled by frontend)
    """
    repo = EvaluationCriterionRepository()

    # Check criterion exists
    criterion = await repo.get_by_id(db, criterion_id)
    if not criterion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evaluation criterion not found"
        )

    # Check if used by any active projects
    projects_count = await repo.count_active_projects_using_criterion(db, criterion_id)
    if projects_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot delete criterion. It is linked to {projects_count} active project(s)."
        )

    # Soft delete
    await repo.delete(db, criterion_id)
