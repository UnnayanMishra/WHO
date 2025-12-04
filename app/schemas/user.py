"""
User Pydantic Schemas

Purpose:
    Pydantic models for user request/response validation

    Separates database models (SQLAlchemy) from API models (Pydantic).
    This prevents exposing internal database structure to API clients.

AI Context:
    All user data flowing through the API is validated by these schemas.
    Invalid data will be rejected automatically with clear error messages.

Usage:
    from app.schemas.user import UserResponse, UserCreate

    @app.get("/users/me", response_model=UserResponse)
    async def get_current_user():
        return user
"""

from pydantic import BaseModel, EmailStr, UUID4, Field, validator
from datetime import datetime
from typing import Optional, List
from enum import Enum

from app.models.user import UserRole, UserStatus


class SortOrder(str, Enum):
    """Sort order enum for list endpoints"""
    ASC = "asc"
    DESC = "desc"


class UserBase(BaseModel):
    """
    Base user schema with common fields

    Used as parent class for other user schemas.
    """
    email: EmailStr = Field(
        ...,
        description="User email address"
    )
    first_name: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="User first name"
    )
    last_name: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="User last name"
    )


class UserCreate(UserBase):
    """
    Schema for creating a new user (Admin only)

    Used by admin endpoints to create users before they can login via SSO.

    Fields:
    - email: User email (must match Azure AD email)
    - first_name: User first name
    - last_name: User last name
    - role: User role (admin or rfp_manager)
    - azure_ad_object_id: Azure AD object ID (optional, filled on first login)
    """
    role: UserRole = Field(
        default=UserRole.RFP_MANAGER,
        description="User role for RBAC"
    )
    azure_ad_object_id: Optional[str] = Field(
        default=None,
        description="Azure AD object ID"
    )


class UserUpdate(BaseModel):
    """
    Schema for updating user information (Admin only)

    All fields are optional. Only provided fields will be updated.
    """
    first_name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="User first name"
    )
    last_name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="User last name"
    )
    role: Optional[UserRole] = Field(
        default=None,
        description="User role"
    )
    status: Optional[UserStatus] = Field(
        default=None,
        description="User status"
    )


class UserResponse(UserBase):
    """
    Schema for user responses

    Returned from API endpoints. Does NOT include sensitive fields.

    Fields:
    - id: User UUID
    - email: User email
    - first_name: User first name
    - last_name: User last name
    - role: User role
    - status: User status
    - last_login_at: Last successful login timestamp
    - created_at: Account creation timestamp
    """
    id: UUID4 = Field(
        ...,
        description="Unique user identifier"
    )
    role: UserRole = Field(
        ...,
        description="User role"
    )
    status: UserStatus = Field(
        ...,
        description="Account status"
    )
    last_login_at: Optional[datetime] = Field(
        default=None,
        description="Last successful login"
    )
    created_at: datetime = Field(
        ...,
        description="Account creation date"
    )

    class Config:
        from_attributes = True  # Pydantic 2.x (was orm_mode in v1)
        json_schema_extra = {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "email": "john.doe@who.int",
                "first_name": "John",
                "last_name": "Doe",
                "role": "rfp_manager",
                "status": "active",
                "last_login_at": "2025-01-05T10:30:00Z",
                "created_at": "2025-01-01T08:00:00Z"
            }
        }


class UserDetailResponse(UserResponse):
    """
    Schema for detailed user responses with audit fields

    Extends UserResponse to include audit tracking fields.
    Used in user management endpoints where full details are needed.

    Additional Fields:
    - created_by: ID of user who created this account
    - updated_by: ID of user who last updated this account
    - updated_at: Timestamp of last update
    - deleted_at: Soft delete timestamp (NULL if active)
    - is_email_verified: Email verification status
    - azure_ad_object_id: Azure AD object ID
    """
    azure_ad_object_id: Optional[str] = Field(
        default=None,
        description="Azure AD object ID"
    )
    created_by: Optional[UUID4] = Field(
        default=None,
        description="ID of user who created this account"
    )
    updated_by: Optional[UUID4] = Field(
        default=None,
        description="ID of user who last updated this account"
    )
    updated_at: datetime = Field(
        ...,
        description="Last update timestamp"
    )
    deleted_at: Optional[datetime] = Field(
        default=None,
        description="Soft delete timestamp (NULL if active)"
    )
    is_email_verified: bool = Field(
        ...,
        description="Email verification status"
    )

    class Config:
        from_attributes = True
        json_schema_extra = {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "email": "john.doe@who.int",
                "first_name": "John",
                "last_name": "Doe",
                "role": "rfp_manager",
                "status": "active",
                "last_login_at": "2025-01-05T10:30:00Z",
                "created_at": "2025-01-01T08:00:00Z",
                "azure_ad_object_id": "azure-ad-guid-here",
                "created_by": "admin-user-id",
                "updated_by": "admin-user-id",
                "updated_at": "2025-01-05T09:00:00Z",
                "deleted_at": None,
                "is_email_verified": True
            }
        }


class UserFilterParams(BaseModel):
    """
    Schema for filtering and searching users

    Used as query parameters in list users endpoint.
    All fields are optional - empty filter returns all users.

    Fields:
    - search: Search by name or email (case-insensitive)
    - role: Filter by role (admin, rfp_manager)
    - status: Filter by status (active, inactive)
    - is_email_verified: Filter by email verification status
    - include_deleted: Include soft-deleted users (admin only)
    """
    search: Optional[str] = Field(
        default=None,
        description="Search by name or email (case-insensitive)",
        max_length=255
    )
    role: Optional[UserRole] = Field(
        default=None,
        description="Filter by role"
    )
    status: Optional[UserStatus] = Field(
        default=None,
        description="Filter by status"
    )
    is_email_verified: Optional[bool] = Field(
        default=None,
        description="Filter by email verification status"
    )
    include_deleted: bool = Field(
        default=False,
        description="Include soft-deleted users (admin only)"
    )


class PaginationParams(BaseModel):
    """
    Schema for pagination parameters

    Used as query parameters in paginated list endpoints.

    Fields:
    - page: Page number (1-indexed)
    - page_size: Number of items per page (max 100)
    - sort_by: Field to sort by
    - sort_order: Sort direction (asc or desc)
    """
    page: int = Field(
        default=1,
        ge=1,
        description="Page number (1-indexed)"
    )
    page_size: int = Field(
        default=20,
        ge=1,
        le=100,
        description="Number of items per page (max 100)"
    )
    sort_by: str = Field(
        default="created_at",
        description="Field to sort by (e.g., created_at, email, role)"
    )
    sort_order: SortOrder = Field(
        default=SortOrder.DESC,
        description="Sort direction (asc or desc)"
    )


class PaginatedUsersResponse(BaseModel):
    """
    Schema for paginated user list response

    Wraps a list of users with pagination metadata.

    Fields:
    - items: List of user objects
    - total: Total number of users matching filter
    - page: Current page number
    - page_size: Number of items per page
    - total_pages: Total number of pages
    """
    items: List[UserDetailResponse] = Field(
        ...,
        description="List of users"
    )
    total: int = Field(
        ...,
        ge=0,
        description="Total number of users matching filter"
    )
    page: int = Field(
        ...,
        ge=1,
        description="Current page number"
    )
    page_size: int = Field(
        ...,
        ge=1,
        description="Number of items per page"
    )
    total_pages: int = Field(
        ...,
        ge=0,
        description="Total number of pages"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "items": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "email": "john.doe@who.int",
                        "first_name": "John",
                        "last_name": "Doe",
                        "role": "rfp_manager",
                        "status": "active",
                        "last_login_at": "2025-01-05T10:30:00Z",
                        "created_at": "2025-01-01T08:00:00Z",
                        "azure_ad_object_id": "azure-ad-guid",
                        "created_by": "admin-id",
                        "updated_by": "admin-id",
                        "updated_at": "2025-01-05T09:00:00Z",
                        "deleted_at": None,
                        "is_email_verified": True
                    }
                ],
                "total": 50,
                "page": 1,
                "page_size": 20,
                "total_pages": 3
            }
        }
