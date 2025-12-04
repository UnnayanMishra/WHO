"""
Schemas Package

Exports all Pydantic schemas for API request/response validation.

Usage:
    from app.schemas import UserCreate, UserResponse
    from app.schemas import ProjectCreate, ProjectResponse
    from app.schemas import DocumentUploadResponse, DocumentResponse
"""

from app.schemas.user import UserCreate, UserUpdate, UserResponse, UserBase
from app.schemas.auth import (
    AzureADLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    LogoutRequest
)
from app.schemas.token import TokenPayload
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
from app.schemas.rfp_document import (
    DocumentUploadResponse,
    DocumentResponse,
    DocumentListItem,
    FileValidationResult,
    VirusScanUpdate
)

__all__ = [
    # User schemas
    "UserCreate",
    "UserUpdate",
    "UserResponse",
    "UserBase",
    # Auth schemas
    "AzureADLoginRequest",
    "TokenResponse",
    "RefreshTokenRequest",
    "LogoutRequest",
    # Token schemas
    "TokenPayload",
    # Project schemas
    "ProjectCreate",
    "ProjectUpdate",
    "ProjectResponse",
    "ProjectListItem",
    "ProjectMemberCreate",
    "ProjectMemberResponse",
    "UserBasicInfo",
    "PaginatedProjectResponse",
    # Document schemas
    "DocumentUploadResponse",
    "DocumentResponse",
    "DocumentListItem",
    "FileValidationResult",
    "VirusScanUpdate",
]
