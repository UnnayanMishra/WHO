"""
User Management API Endpoints

Purpose:
    RESTful API endpoints for user CRUD operations

    Endpoints:
    - GET    /users          - List users with pagination/filtering (Admin only)
    - GET    /users/{id}     - Get user by ID
    - POST   /users          - Create new user (Admin only)
    - PATCH  /users/{id}     - Update user (Admin only)
    - DELETE /users/{id}     - Soft delete user (Admin only)
    - POST   /users/{id}/restore - Restore deleted user (Admin only)
    - POST   /users/activate - Activate user via email token (Public)
    - POST   /users/{id}/resend-activation - Resend activation email (Admin only)
    - POST   /users/{id}/verify-email - Manually verify email (Admin only)

AI Context:
    All admin endpoints require authentication and RBAC middleware.
    Endpoints use UserService for business logic.
    Pydantic schemas handle request/response validation.

Usage:
    Include in main router:
    from app.api.v1.endpoints import users
    app.include_router(users.router, prefix="/api/v1", tags=["users"])
"""

from typing import Optional
from uuid import UUID
import logging

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.core.dependencies import get_current_user
from app.models.user import User, UserRole, UserStatus
from app.services.user import get_user_service
from app.schemas.user import (
    UserCreate,
    UserUpdate,
    UserDetailResponse,
    PaginatedUsersResponse,
    SortOrder
)

logger = logging.getLogger("rfp_tool.api.users")

router = APIRouter()


@router.get(
    "/users",
    response_model=PaginatedUsersResponse,
    summary="List users",
    description="List all users with pagination, filtering, and sorting. Admin only.",
)
async def list_users(
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page (max 100)"),
    sort_by: str = Query("created_at", description="Field to sort by"),
    sort_order: SortOrder = Query(SortOrder.DESC, description="Sort direction"),
    search: Optional[str] = Query(None, description="Search by name or email"),
    role: Optional[UserRole] = Query(None, description="Filter by role"),
    status: Optional[UserStatus] = Query(None, description="Filter by status"),
    is_email_verified: Optional[bool] = Query(None, description="Filter by email verification"),
    include_deleted: bool = Query(False, description="Include soft-deleted users"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    List users with pagination and filtering

    **Permission:** Admin only

    **Query Parameters:**
    - page: Page number (default: 1)
    - page_size: Items per page (default: 20, max: 100)
    - sort_by: Field to sort by (default: created_at)
    - sort_order: Sort direction asc/desc (default: desc)
    - search: Search term for name/email
    - role: Filter by role (admin, rfp_manager)
    - status: Filter by status (active, inactive)
    - is_email_verified: Filter by email verification (true/false)
    - include_deleted: Include soft-deleted users (default: false)

    **Returns:**
    - items: List of users
    - total: Total count matching filters
    - page: Current page
    - page_size: Items per page
    - total_pages: Total number of pages
    """
    user_service = get_user_service()

    users, total = await user_service.list_users(
        db=db,
        current_user=current_user,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order.value,
        search=search,
        role=role,
        status=status,
        is_email_verified=is_email_verified,
        include_deleted=include_deleted
    )

    total_pages = (total + page_size - 1) // page_size if total > 0 else 0

    return PaginatedUsersResponse(
        items=[UserDetailResponse.model_validate(user) for user in users],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages
    )


@router.get(
    "/users/{user_id}",
    response_model=UserDetailResponse,
    summary="Get user by ID",
    description="Retrieve user details by ID. Admins can view any user, others can only view themselves.",
)
async def get_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Get user by ID

    **Permission:** Admin can view any user, regular users can only view themselves

    **Path Parameters:**
    - user_id: UUID of the user

    **Returns:**
    - User details with audit fields
    """
    user_service = get_user_service()

    user = await user_service.get_user_by_id(
        db=db,
        current_user=current_user,
        user_id=user_id
    )

    return UserDetailResponse.model_validate(user)


@router.post(
    "/users",
    response_model=UserDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create new user",
    description="Create a new user account. Admin only. Welcome email with activation link will be sent.",
)
async def create_user(
    user_data: UserCreate,
    send_welcome_email: bool = Query(True, description="Send welcome email with activation link"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Create new user

    **Permission:** Admin only

    **Request Body:**
    - email: User email address
    - first_name: User first name
    - last_name: User last name
    - role: User role (default: rfp_manager)
    - azure_ad_object_id: Azure AD object ID (optional)

    **Query Parameters:**
    - send_welcome_email: Send welcome email (default: true)

    **Returns:**
    - Created user details

    **Side Effects:**
    - User created with INACTIVE status
    - Activation token generated (24 hour expiry)
    - Welcome email sent with activation link
    """
    user_service = get_user_service()

    user = await user_service.create_user(
        db=db,
        current_user=current_user,
        email=user_data.email,
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        role=user_data.role,
        send_welcome_email=send_welcome_email
    )

    return UserDetailResponse.model_validate(user)


@router.patch(
    "/users/{user_id}",
    response_model=UserDetailResponse,
    summary="Update user",
    description="Update user information. Admin only.",
)
async def update_user(
    user_id: UUID,
    user_data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Update user

    **Permission:** Admin only

    **Path Parameters:**
    - user_id: UUID of the user to update

    **Request Body (all optional):**
    - first_name: New first name
    - last_name: New last name
    - role: New role
    - status: New status

    **Returns:**
    - Updated user details

    **Notes:**
    - Only provided fields will be updated
    - Audit fields (updated_by, updated_at) automatically tracked
    """
    user_service = get_user_service()

    user = await user_service.update_user(
        db=db,
        current_user=current_user,
        user_id=user_id,
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        role=user_data.role,
        status=user_data.status
    )

    return UserDetailResponse.model_validate(user)


@router.delete(
    "/users/{user_id}",
    response_model=UserDetailResponse,
    summary="Delete user",
    description="Soft delete user account. Admin only. Cannot delete yourself.",
)
async def delete_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Delete user (soft delete)

    **Permission:** Admin only

    **Path Parameters:**
    - user_id: UUID of the user to delete

    **Returns:**
    - Deleted user details (with deleted_at timestamp)

    **Notes:**
    - This is a soft delete (deleted_at is set, record not removed)
    - User status automatically set to INACTIVE
    - Cannot delete your own account
    - Deleted users can be restored later
    """
    user_service = get_user_service()

    user = await user_service.delete_user(
        db=db,
        current_user=current_user,
        user_id=user_id
    )

    return UserDetailResponse.model_validate(user)


@router.post(
    "/users/{user_id}/restore",
    response_model=UserDetailResponse,
    summary="Restore deleted user",
    description="Restore a soft-deleted user account. Admin only.",
)
async def restore_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Restore soft-deleted user

    **Permission:** Admin only

    **Path Parameters:**
    - user_id: UUID of the user to restore

    **Returns:**
    - Restored user details (deleted_at cleared)

    **Notes:**
    - Clears deleted_at timestamp
    - User status remains as it was before deletion
    - Audit trail (restored_by) is tracked
    """
    user_service = get_user_service()

    user = await user_service.restore_user(
        db=db,
        current_user=current_user,
        user_id=user_id
    )

    return UserDetailResponse.model_validate(user)


@router.post(
    "/users/activate",
    response_model=UserDetailResponse,
    summary="Activate user account",
    description="Activate user account via email activation token. Public endpoint.",
)
async def activate_user(
    token: str = Query(..., description="Activation token from email link"),
    db: AsyncSession = Depends(get_db)
):
    """
    Activate user account via email token

    **Permission:** Public (no authentication required)

    **Query Parameters:**
    - token: Activation token from email link

    **Returns:**
    - Activated user details

    **Side Effects:**
    - Email marked as verified (is_email_verified = true)
    - User status set to ACTIVE
    - Activation token consumed (cleared from database)

    **Errors:**
    - 400: Invalid or expired token
    """
    user_service = get_user_service()

    user = await user_service.activate_user_by_token(
        db=db,
        token=token
    )

    return UserDetailResponse.model_validate(user)


@router.post(
    "/users/{user_id}/resend-activation",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Resend activation email",
    description="Resend activation email to user. Admin only.",
)
async def resend_activation_email(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Resend activation email

    **Permission:** Admin only

    **Path Parameters:**
    - user_id: UUID of the user

    **Returns:**
    - 204 No Content on success

    **Side Effects:**
    - New activation token generated (24 hour expiry)
    - Activation reminder email sent
    """
    user_service = get_user_service()

    await user_service.resend_activation_email(
        db=db,
        current_user=current_user,
        user_id=user_id
    )

    return None


@router.post(
    "/users/{user_id}/verify-email",
    response_model=UserDetailResponse,
    summary="Manually verify email",
    description="Manually verify user's email without requiring token. Admin only.",
)
async def manually_verify_email(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Manually verify user email

    **Permission:** Admin only

    **Path Parameters:**
    - user_id: UUID of the user

    **Returns:**
    - Updated user details

    **Side Effects:**
    - Email marked as verified (is_email_verified = true)
    - Activation token cleared
    - Audit trail (verified_by) tracked

    **Use Case:**
    - Admin can bypass email verification process
    - Useful for troubleshooting or manual account setup
    """
    user_service = get_user_service()

    user = await user_service.manually_verify_email(
        db=db,
        current_user=current_user,
        user_id=user_id
    )

    return UserDetailResponse.model_validate(user)
