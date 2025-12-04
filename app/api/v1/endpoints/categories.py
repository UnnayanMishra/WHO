"""
Categories API Endpoints (User Story #03)

Purpose:
    REST API endpoints for category management

Endpoints:
    POST   /api/v1/categories              - Create category (ADMIN only)
    GET    /api/v1/categories              - List categories with filters (use status=active for dropdown)
    GET    /api/v1/categories/{id}         - Get category by ID
    PATCH  /api/v1/categories/{id}         - Update category name/description (ADMIN)
    PATCH  /api/v1/categories/{id}/status  - Activate/Deactivate (ADMIN)
    DELETE /api/v1/categories/{id}         - Delete category (ADMIN)

Business Rules:
    - Category names must be unique (case-insensitive)
    - Only ADMIN can create/update/delete categories
    - INACTIVE categories remain linked to existing projects
    - INACTIVE categories don't appear in project creation dropdown (use status=active filter)
    - Cannot delete category if linked to any active project
"""

from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_active_user, require_admin
from app.models.user import User
from app.schemas.category import (
    CategoryCreate,
    CategoryUpdate,
    CategoryStatusUpdate,
    CategoryResponse,
    CategoryListResponse,
    CategoryStatus
)
from app.db.repositories.category import CategoryRepository

router = APIRouter(prefix="/categories", tags=["categories"])


@router.post(
    "",
    response_model=CategoryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Category"
)
async def create_category(
    category_data: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CategoryResponse:
    """
    Create new RFP category (Super Admin only)

    Business Rules:
    - Category name must be unique (case-insensitive)
    - Name must be 3-100 characters
    - Created with ACTIVE status by default
    - Only ADMIN can create categories

    Returns:
        CategoryResponse: Created category with all fields
    """
    repo = CategoryRepository()

    # Check for duplicate name (case-insensitive)
    existing = await repo.get_by_name(db, category_data.name)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category with name '{category_data.name}' already exists"
        )

    # Create category
    category = await repo.create(db, {
        "name": category_data.name,
        "description": category_data.description,
        "status": CategoryStatus.ACTIVE.value,
        "created_by_user_id": current_user.id
    })

    return CategoryResponse.model_validate(category)


@router.get(
    "",
    response_model=CategoryListResponse,
    summary="List All Categories"
)
async def list_categories(
    status: Optional[CategoryStatus] = Query(
        None,
        description="Filter by status (active/inactive). Omit to show all."
    ),
    search: Optional[str] = Query(
        None,
        description="Search by name or description"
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
) -> CategoryListResponse:
    """
    List all categories with pagination and filtering

    Used for:
    - Category Management Table (shows ALL categories when no status filter)
    - Project creation dropdown (use status=active to get only active categories)

    Features:
    - Pagination support
    - Filter by status (optional) - Use status=active for project dropdowns
    - Search by name/description
    - Sort by name, status, or created_at
    - Includes project_count for each category

    Examples:
    - Get all categories: /api/v1/categories
    - Get active only (for dropdown): /api/v1/categories?status=active&page_size=100
    - Search categories: /api/v1/categories?search=technical

    Available to all authenticated users.
    """
    repo = CategoryRepository()

    skip = (page - 1) * page_size
    categories, total = await repo.get_all(
        db,
        status=status.value if status else None,
        search=search,
        skip=skip,
        limit=page_size,
        sort_by=sort_by,
        sort_order=sort_order
    )

    # Add project count for each category
    category_responses = []
    for category in categories:
        project_count = await repo.count_active_projects(db, category.id)
        category_dict = {
            "id": category.id,
            "name": category.name,
            "description": category.description,
            "status": category.status,
            "created_by_user_id": category.created_by_user_id,
            "created_at": category.created_at,
            "updated_at": category.updated_at,
            "deleted_at": category.deleted_at,
            "project_count": project_count
        }
        category_responses.append(CategoryResponse(**category_dict))

    return CategoryListResponse(
        categories=category_responses,
        total=total,
        page=page,
        page_size=page_size
    )


@router.get(
    "/{category_id}",
    response_model=CategoryResponse,
    summary="Get Category by ID"
)
async def get_category(
    category_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CategoryResponse:
    """
    Get category by ID with project count

    Returns:
        CategoryResponse: Category details with project_count
    """
    repo = CategoryRepository()
    category = await repo.get_by_id(db, category_id)

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    # Add project count
    project_count = await repo.count_active_projects(db, category.id)
    category_dict = {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "status": category.status,
        "created_by_user_id": category.created_by_user_id,
        "created_at": category.created_at,
        "updated_at": category.updated_at,
        "deleted_at": category.deleted_at,
        "project_count": project_count
    }

    return CategoryResponse(**category_dict)


@router.patch(
    "/{category_id}",
    response_model=CategoryResponse,
    summary="Update Category"
)
async def update_category(
    category_id: UUID,
    update_data: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CategoryResponse:
    """
    Update category details (Super Admin only)

    Can update: name, description
    Cannot update: status (use separate endpoint)

    Business Rules:
    - Category name must remain unique (case-insensitive)
    - Only ADMIN can update categories
    """
    repo = CategoryRepository()

    # Check category exists
    category = await repo.get_by_id(db, category_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    # Check for duplicate name if changing name
    if update_data.name and update_data.name.lower() != category.name.lower():
        existing = await repo.get_by_name(db, update_data.name, exclude_id=category_id)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Category with name '{update_data.name}' already exists"
            )

    # Update category
    update_dict = update_data.model_dump(exclude_unset=True)
    updated_category = await repo.update(db, category_id, update_dict)

    return CategoryResponse.model_validate(updated_category)


@router.patch(
    "/{category_id}/status",
    response_model=CategoryResponse,
    summary="Activate/Deactivate Category"
)
async def update_category_status(
    category_id: UUID,
    status_update: CategoryStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> CategoryResponse:
    """
    Activate or deactivate category (Super Admin only)

    Business Rules:
    - INACTIVE categories remain linked to existing projects
    - INACTIVE categories do NOT appear in project creation dropdown
    - Can reactivate at any time
    - System displays confirmation prompt (handled by frontend)
    """
    repo = CategoryRepository()

    category = await repo.get_by_id(db, category_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    updated_category = await repo.update(
        db,
        category_id,
        {"status": status_update.status.value}
    )

    return CategoryResponse.model_validate(updated_category)


@router.delete(
    "/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete Category"
)
async def delete_category(
    category_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> None:
    """
    Delete category (Super Admin only)

    Business Rules:
    - Cannot delete if linked to any active project
    - Soft delete (sets deleted_at timestamp)
    - Confirmation prompt displayed (handled by frontend)
    - Success message shown after deletion (handled by frontend)
    """
    repo = CategoryRepository()

    # Check category exists
    category = await repo.get_by_id(db, category_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    # Check if used by any active projects
    project_count = await repo.count_active_projects(db, category_id)
    if project_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot delete category. It is linked to {project_count} active project(s)."
        )

    # Soft delete
    await repo.delete(db, category_id)
