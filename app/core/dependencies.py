"""
FastAPI Dependencies for Authentication and Authorization

Purpose:
    Reusable dependencies for protecting API endpoints

    Provides:
    - get_current_user: Extract user from JWT token
    - get_current_active_user: Ensure user is active
    - require_admin: Check admin role (RBAC)
    - require_rfp_manager: Check RFP manager role (RBAC)

AI Context:
    These are FastAPI dependency injection functions.
    They run before endpoint handlers and provide validated data.

    Dependency Chain:
    get_current_user → get_current_active_user → require_admin
                     ↘ require_rfp_manager

Usage:
    from app.core.dependencies import get_current_active_user

    @app.get("/api/v1/users/me")
    async def get_me(
        current_user: User = Depends(get_current_active_user)
    ):
        return current_user

Dependencies Explained:
    - get_current_user: Validates JWT, returns User (even if inactive)
    - get_current_active_user: Validates JWT + checks user is active
    - require_admin: Validates JWT + checks user has admin role
    - require_rfp_manager: Validates JWT + checks user has rfp_manager role
"""

from typing import Optional
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text, select, func
import logging

from app.db.base import get_db
from app.core.security import decode_token
from app.db.repositories import execute_user_operation
from app.models.user import User, UserRole, UserStatus
from app.models.token_blacklist import TokenBlacklist
from app.core.exceptions import (
    InvalidTokenError,
    TokenBlacklistedError,
    UserNotFoundError,
    UserInactiveError,
    InsufficientPermissionsError
)
from app.core.config import settings
from app.core.logging_utils import log_function_call
from uuid import UUID
from fastapi import Path

logger = logging.getLogger("rfp_tool.dependencies")

# Security scheme for FastAPI docs
security = HTTPBearer()


@log_function_call(level="debug", exclude_args=["credentials", "db"])
async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Extract and validate current user from JWT token

    This is the BASE dependency for all protected endpoints.
    Other dependencies build on top of this.

    Workflow:
    1. Extract token from Authorization header
    2. Decode and validate token
    3. Check if token is blacklisted
    4. Lookup user by ID from token
    5. Return user object

    Args:
        credentials: HTTPBearer credentials (token from header)
        db: Database session (injected)

    Returns:
        User object

    Raises:
        InvalidTokenError: If token invalid or expired
        TokenBlacklistedError: If token blacklisted
        UserNotFoundError: If user not found

    AI Notes:
        - Does NOT check if user is active (that's get_current_active_user)
        - Does NOT check user role (that's require_admin/require_rfp_manager)
        - Validates token structure and expiration
        - Checks token blacklist

    Token Format:
        Authorization: Bearer <jwt_token>
    """
    try:
        # Extract token from credentials (decorator handles function entry logging)
        token = credentials.credentials

        # Decode token
        try:
            payload = decode_token(token)
        except ValueError as e:
            logger.warning(
                "Token decode failed",
                extra={"error": str(e)}
            )
            raise InvalidTokenError(str(e))

        # Extract user ID and JTI
        user_id = payload.get("sub")
        token_jti = payload.get("jti")

        if not user_id or not token_jti:
            logger.warning(
                "Token missing required claims",
                extra={"has_sub": bool(user_id), "has_jti": bool(token_jti)}
            )
            raise InvalidTokenError("Token missing required claims")

        # Check if token is blacklisted
        # AI Note: Using SQLAlchemy ORM for security (parameterized queries prevent SQL injection)
        result = await db.execute(
            select(TokenBlacklist).where(
                TokenBlacklist.token_jti == token_jti,
                TokenBlacklist.expires_at > func.current_timestamp()
            )
        )
        if result.scalar_one_or_none() is not None:
            logger.warning(
                "Attempted use of blacklisted token",
                extra={"jti": token_jti, "user_id": user_id}
            )
            raise TokenBlacklistedError("Token has been revoked. Please login again.")

        # Lookup user
        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            logger.warning(
                "Token for non-existent user",
                extra={"user_id": user_id}
            )
            raise UserNotFoundError("User not found")

        # Decorator handles successful completion logging
        return user

    except (InvalidTokenError, TokenBlacklistedError, UserNotFoundError):
        # Re-raise our custom exceptions (will be handled by exception handlers)
        raise

    except Exception as e:
        logger.error(
            "Unexpected error in get_current_user",
            extra={
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise InvalidTokenError("Token validation failed")


@log_function_call(level="debug", exclude_args=["current_user"])
async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Get current user and ensure they are active

    Builds on get_current_user by adding active status check.

    Args:
        current_user: User from get_current_user dependency

    Returns:
        Active user object

    Raises:
        UserInactiveError: If user status is not ACTIVE

    AI Notes:
        - Most endpoints should use THIS dependency, not get_current_user
        - Prevents inactive users from accessing API
        - Admin endpoints may bypass this to allow admin actions on inactive users

    Business Rule:
        Only users with status=ACTIVE can access protected endpoints
    """
    if current_user.status != UserStatus.ACTIVE:
        logger.warning(
            "Inactive user attempted to access protected endpoint",
            extra={
                "user_id": str(current_user.id),
                "email": current_user.email,
                "status": current_user.status.value
            }
        )
        raise UserInactiveError("Your account is inactive. Please contact your administrator.")

    return current_user


@log_function_call(level="debug", exclude_args=["current_user"])
async def require_admin(
    current_user: User = Depends(get_current_active_user)
) -> User:
    """
    Require user to have admin role

    Used for admin-only endpoints (user management, etc.)

    Args:
        current_user: Active user from get_current_active_user

    Returns:
        Admin user object

    Raises:
        InsufficientPermissionsError: If user is not admin

    AI Notes:
        - Use for admin-only endpoints
        - User must be both ACTIVE and ADMIN
        - Logs all admin access attempts

    Example:
        @app.post("/api/v1/users")
        async def create_user(
            user_data: UserCreate,
            admin: User = Depends(require_admin)
        ):
            # Only admins can create users
            ...
    """
    if current_user.role != UserRole.ADMIN:
        logger.warning(
            "Non-admin attempted to access admin endpoint",
            extra={
                "user_id": str(current_user.id),
                "email": current_user.email,
                "role": current_user.role.value
            }
        )
        raise InsufficientPermissionsError("Admin access required")

    # Decorator handles successful completion logging
    return current_user


@log_function_call(level="debug", exclude_args=["current_user"])
async def require_rfp_manager(
    current_user: User = Depends(get_current_active_user)
) -> User:
    """
    Require user to have rfp_manager role

    Used for RFP management endpoints (create RFP, generate documents, etc.)

    Args:
        current_user: Active user from get_current_active_user

    Returns:
        RFP manager user object

    Raises:
        InsufficientPermissionsError: If user is not rfp_manager or admin

    AI Notes:
        - Admins are also allowed (admin can do anything)
        - Use for RFP-specific endpoints
        - User must be both ACTIVE and (RFP_MANAGER or ADMIN)

    Example:
        @app.post("/api/v1/rfps")
        async def create_rfp(
            rfp_data: RFPCreate,
            manager: User = Depends(require_rfp_manager)
        ):
            # Only RFP managers can create RFPs
            ...
    """
    # Allow both RFP managers and admins
    if current_user.role not in [UserRole.RFP_MANAGER, UserRole.ADMIN]:
        logger.warning(
            "Non-RFP-manager attempted to access RFP endpoint",
            extra={
                "user_id": str(current_user.id),
                "email": current_user.email,
                "role": current_user.role.value
            }
        )
        raise InsufficientPermissionsError("RFP Manager access required")

    # Decorator handles successful completion logging
    return current_user


# ============================================================================
# PROJECT-LEVEL RBAC DEPENDENCIES
# ============================================================================


async def verify_project_member(
    db: AsyncSession,
    project_id: UUID,
    user_id: UUID,
    user: "User" = None
):
    """
    Verify user is a member of the specified project (any role)

    This is a helper function used by dependencies below.

    Args:
        db: Database session
        project_id: Project UUID
        user_id: User UUID
        user: User object (optional, for ADMIN check)

    Returns:
        ProjectMember object

    Raises:
        HTTPException 403: If user is not a member of the project

    Business Rules:
        - User must be in project_members table for this project
        - Both PROJECT_MANAGER and PANEL_MEMBER roles pass this check
        - ADMINs bypass all checks
    """
    from app.db.repositories.project_member import ProjectMemberRepository
    from app.models.project import ProjectRole
    from app.models.user import UserRole

    # ADMIN bypass - create virtual membership
    if user and user.role == UserRole.ADMIN.value:
        from app.models.project_member import ProjectMember
        virtual_member = ProjectMember(
            project_id=project_id,
            user_id=user_id,
            project_role=ProjectRole.PROJECT_MANAGER.value
        )
        virtual_member.user = user
        return virtual_member

    repo = ProjectMemberRepository()
    member = await repo.get_membership(db, project_id, user_id)

    if not member:
        logger.warning(
            "User attempted to access project they are not a member of",
            extra={
                "user_id": str(user_id),
                "project_id": str(project_id)
            }
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this project"
        )

    return member


async def verify_project_manager(
    db: AsyncSession,
    project_id: UUID,
    user_id: UUID,
    user: "User" = None
):
    """
    Verify user is a PROJECT_MANAGER of the specified project

    This is a helper function used by dependencies below.

    Args:
        db: Database session
        project_id: Project UUID
        user_id: User UUID
        user: User object (optional, for ADMIN check)

    Returns:
        ProjectMember object with PROJECT_MANAGER role

    Raises:
        HTTPException 403: If user is not a PROJECT_MANAGER

    Business Rules:
        - User must be in project_members table
        - User's project_role must be PROJECT_MANAGER (not PANEL_MEMBER)
        - ADMINs bypass all checks
    """
    from app.models.project import ProjectRole
    from app.models.user import UserRole

    # ADMIN bypass - create virtual PROJECT_MANAGER membership
    if user and user.role == UserRole.ADMIN.value:
        from app.models.project_member import ProjectMember
        virtual_member = ProjectMember(
            project_id=project_id,
            user_id=user_id,
            project_role=ProjectRole.PROJECT_MANAGER.value
        )
        virtual_member.user = user
        return virtual_member

    member = await verify_project_member(db, project_id, user_id)

    if member.project_role != ProjectRole.PROJECT_MANAGER.value:
        logger.warning(
            "User with insufficient project role attempted restricted action",
            extra={
                "user_id": str(user_id),
                "project_id": str(project_id),
                "user_role": member.project_role,
                "required_role": "PROJECT_MANAGER"
            }
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="PROJECT_MANAGER role required for this action"
        )

    return member


async def get_current_project_member(
    project_id: UUID = Path(..., description="Project ID"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Dependency: Get current user's project membership

    Use this for endpoints that require user to be ANY member of the project
    (read-only operations, viewing, downloading)

    Args:
        project_id: Project ID from path parameter
        db: Database session (injected)
        current_user: Current authenticated user (injected)

    Returns:
        ProjectMember object for current user in this project

    Raises:
        HTTPException 403: If user is not a member

    Example:
        @router.get("/projects/{project_id}/documents")
        async def list_documents(
            member: ProjectMember = Depends(get_current_project_member)
        ):
            # Any project member can list documents
            ...
    """
    return await verify_project_member(db, project_id, current_user.id, current_user)


async def get_current_project_manager(
    project_id: UUID = Path(..., description="Project ID"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Dependency: Get current user as PROJECT_MANAGER

    Use this for endpoints that require PROJECT_MANAGER role
    (upload, edit, delete operations)

    Args:
        project_id: Project ID from path parameter
        db: Database session (injected)
        current_user: Current authenticated user (injected)

    Returns:
        ProjectMember object (guaranteed to be PROJECT_MANAGER)

    Raises:
        HTTPException 403: If user is not PROJECT_MANAGER

    Example:
        @router.post("/projects/{project_id}/documents")
        async def upload_document(
            manager: ProjectMember = Depends(get_current_project_manager)
        ):
            # Only PROJECT_MANAGER can upload
            ...
    """
    return await verify_project_manager(db, project_id, current_user.id, current_user)
