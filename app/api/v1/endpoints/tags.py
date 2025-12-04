"""
Tag API Endpoints (User Story #05)

Purpose:
    REST API endpoints for tag management

Endpoints:
    POST   /api/v1/tags                - Create tag (ADMIN only)
    GET    /api/v1/tags                - List tags with filters (use status=active for dropdown)
    GET    /api/v1/tags/search         - Search tags for autocomplete
    GET    /api/v1/tags/{id}           - Get tag by ID
    PATCH  /api/v1/tags/{id}           - Update tag name (ADMIN)
    PATCH  /api/v1/tags/{id}/status    - Activate/Deactivate (ADMIN)
    DELETE /api/v1/tags/{id}           - Delete tag (ADMIN)

Business Rules:
    - Tag names must be unique (case-insensitive)
    - Only ADMIN can create/update/delete tags via API
    - INACTIVE tags remain linked to existing proposals
    - INACTIVE tags don't appear in proposal upload dropdown (use status=active filter)
    - Cannot delete tag if linked to any proposals
    - Project Managers can auto-create tags during proposal upload (separate logic)
"""

from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_active_user, require_admin
from app.models.user import User
from app.schemas.tag import (
    TagCreate,
    TagUpdate,
    TagStatusUpdate,
    TagResponse,
    TagListResponse
)
from app.db.repositories.tag import TagRepository
from app.models.enums import TagStatus

router = APIRouter(prefix="/tags", tags=["tags"])


@router.post(
    "",
    response_model=TagResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Tag"
)
async def create_tag(
    tag_data: TagCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> TagResponse:
    """
    Create new tag (Super Admin only)

    Business Rules:
    - Tag name must be unique (case-insensitive)
    - Name must be 3-200 characters
    - Created with ACTIVE status by default
    - Only ADMIN can create tags via API
    - Project Managers can auto-create tags during proposal upload (different flow)

    Returns:
        TagResponse: Created tag with all fields
    """
    repo = TagRepository()

    # Check for duplicate name (case-insensitive)
    existing = await repo.get_by_name(db, tag_data.name)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tag with name '{tag_data.name}' already exists"
        )

    # Create tag
    tag = await repo.create(db, {
        "name": tag_data.name,
        "status": TagStatus.ACTIVE.value,
        "created_by_user_id": current_user.id
    })

    return TagResponse.model_validate(tag)


@router.get(
    "",
    response_model=TagListResponse,
    summary="List All Tags"
)
async def list_tags(
    status: Optional[TagStatus] = Query(
        None,
        description="Filter by status (active/inactive). Omit to show all."
    ),
    search: Optional[str] = Query(
        None,
        description="Search by name"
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
) -> TagListResponse:
    """
    List all tags with pagination and filtering

    Used for:
    - Tag Management Table (shows ALL tags when no status filter)
    - Proposal upload dropdown (use status=active to get only active tags)

    Features:
    - Pagination support
    - Filter by status (optional) - Use status=active for proposal dropdowns
    - Search by name
    - Sort by name, status, or created_at
    - Includes proposals_count for each tag

    Examples:
    - Get all tags: /api/v1/tags
    - Get active only (for dropdown): /api/v1/tags?status=active&page_size=100
    - Search tags: /api/v1/tags?search=financial

    Available to all authenticated users.
    """
    repo = TagRepository()

    skip = (page - 1) * page_size
    tags, total = await repo.get_all(
        db,
        status=status.value if status else None,
        search=search,
        skip=skip,
        limit=page_size,
        sort_by=sort_by,
        sort_order=sort_order
    )

    # Add proposals count for each tag
    tag_responses = []
    for tag in tags:
        proposals_count = await repo.count_proposals_using_tag(db, tag.id)
        tag_dict = {
            "id": tag.id,
            "name": tag.name,
            "status": tag.status,
            "created_by_user_id": tag.created_by_user_id,
            "created_at": tag.created_at,
            "updated_at": tag.updated_at,
            "deleted_at": tag.deleted_at,
            "proposals_count": proposals_count
        }
        tag_responses.append(TagResponse(**tag_dict))

    return TagListResponse(
        tags=tag_responses,
        total=total,
        page=page,
        page_size=page_size
    )


@router.get(
    "/search",
    response_model=list[TagResponse],
    summary="Search Tags for Autocomplete"
)
async def search_tags(
    q: str = Query(..., min_length=1, description="Search term"),
    limit: int = Query(10, ge=1, le=50, description="Maximum results"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> list[TagResponse]:
    """
    Search tags by name for autocomplete (used in proposal upload)

    Business Rules:
    - Returns only ACTIVE tags (inactive excluded)
    - Case-insensitive search
    - Results ordered by name
    - Limited to configured maximum (default 10)

    Query Parameters:
    - q: Search term (required, min 1 character)
    - limit: Maximum results to return (1-50, default 10)

    Returns:
        List of matching active tags

    Example:
    - /api/v1/tags/search?q=fin -> Returns ["Financial Proposal", "Finance Report"]
    """
    repo = TagRepository()

    tags = await repo.search_tags(db, q, limit=limit)

    # Return simple list without proposals count (for autocomplete performance)
    return [TagResponse.model_validate(tag) for tag in tags]


@router.get(
    "/{tag_id}",
    response_model=TagResponse,
    summary="Get Tag by ID"
)
async def get_tag(
    tag_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> TagResponse:
    """
    Get tag by ID with proposals count

    Returns:
        TagResponse: Tag details with proposals_count
    """
    repo = TagRepository()
    tag = await repo.get_by_id(db, tag_id)

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Add proposals count
    proposals_count = await repo.count_proposals_using_tag(db, tag.id)
    tag_dict = {
        "id": tag.id,
        "name": tag.name,
        "status": tag.status,
        "created_by_user_id": tag.created_by_user_id,
        "created_at": tag.created_at,
        "updated_at": tag.updated_at,
        "deleted_at": tag.deleted_at,
        "proposals_count": proposals_count
    }

    return TagResponse(**tag_dict)


@router.patch(
    "/{tag_id}",
    response_model=TagResponse,
    summary="Update Tag"
)
async def update_tag(
    tag_id: UUID,
    update_data: TagUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> TagResponse:
    """
    Update tag details (Super Admin only)

    Can update: name
    Cannot update: status (use separate endpoint)

    Business Rules:
    - Tag name must remain unique (case-insensitive)
    - Only ADMIN can update tags
    """
    repo = TagRepository()

    # Check tag exists
    tag = await repo.get_by_id(db, tag_id)
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Check for duplicate name if changing name
    if update_data.name and update_data.name.lower() != tag.name.lower():
        existing = await repo.get_by_name(db, update_data.name, exclude_id=tag_id)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Tag with name '{update_data.name}' already exists"
            )

    # Update tag
    update_dict = update_data.model_dump(exclude_unset=True)
    updated_tag = await repo.update(db, tag_id, update_dict)

    return TagResponse.model_validate(updated_tag)


@router.patch(
    "/{tag_id}/status",
    response_model=TagResponse,
    summary="Activate/Deactivate Tag"
)
async def update_tag_status(
    tag_id: UUID,
    status_update: TagStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> TagResponse:
    """
    Activate or deactivate tag (Super Admin only)

    Business Rules:
    - INACTIVE tags remain linked to existing proposals
    - INACTIVE tags do NOT appear in proposal upload dropdown
    - Can reactivate at any time
    - System displays confirmation prompt (handled by frontend)
    """
    repo = TagRepository()

    tag = await repo.get_by_id(db, tag_id)
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    updated_tag = await repo.update(
        db,
        tag_id,
        {"status": status_update.status.value}
    )

    return TagResponse.model_validate(updated_tag)


@router.delete(
    "/{tag_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete Tag"
)
async def delete_tag(
    tag_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
) -> None:
    """
    Delete tag (Super Admin only)

    Business Rules:
    - Cannot delete if linked to any proposals
    - Soft delete (sets deleted_at timestamp)
    - Confirmation prompt displayed (handled by frontend)
    - Success message shown after deletion (handled by frontend)
    """
    repo = TagRepository()

    # Check tag exists
    tag = await repo.get_by_id(db, tag_id)
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Check if used by any proposals
    proposals_count = await repo.count_proposals_using_tag(db, tag_id)
    if proposals_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot delete tag. It is linked to {proposals_count} proposal(s)."
        )

    # Soft delete
    await repo.delete(db, tag_id)

