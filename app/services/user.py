"""
User Management Service

Purpose:
    Business logic layer for user management operations

    Handles:
    - User CRUD operations with validation
    - Email activation workflow
    - Permission checks
    - Audit trail tracking
    - Email notifications

AI Context:
    UserService orchestrates between repository (data access) and API (endpoints).
    Contains business rules like "cannot delete self", "send welcome email on creation", etc.

Usage:
    from app.services.user import UserService

    user_service = UserService()
    users = await user_service.list_users(
        db=db,
        current_user=admin_user,
        page=1,
        page_size=20
    )
"""

from typing import Optional, List, Tuple
from datetime import datetime
from uuid import UUID
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole, UserStatus
from app.db.repositories.user import execute_user_operation
from app.services.email import get_email_service
from app.core.exceptions import (
    UserNotFoundError,
    UserAlreadyExistsError,
    CannotDeleteSelfError,
    InsufficientPermissionsError,
    InvalidActivationTokenError,
    ActivationTokenExpiredError
)
from app.core.config import settings

logger = logging.getLogger("rfp_tool.services.user")


class UserService:
    """
    User management service with business logic

    Handles all user management operations including:
    - Creating users with email activation
    - Updating user information
    - Soft deleting/restoring users
    - Email verification workflow
    - RBAC permission checks
    """

    def __init__(self):
        """Initialize user service"""
        self.email_service = get_email_service()

    async def list_users(
        self,
        db: AsyncSession,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "created_at",
        sort_order: str = "desc",
        search: Optional[str] = None,
        role: Optional[UserRole] = None,
        status: Optional[UserStatus] = None,
        is_email_verified: Optional[bool] = None,
        include_deleted: bool = False
    ) -> Tuple[List[User], int]:
        """
        List users with pagination and filtering

        Args:
            db: Database session
            current_user: User making the request (for permission check)
            page: Page number (1-indexed)
            page_size: Items per page
            sort_by: Field to sort by
            sort_order: Sort direction (asc/desc)
            search: Search term for name/email
            role: Filter by role
            status: Filter by status
            is_email_verified: Filter by email verification
            include_deleted: Include soft-deleted users (admin only)

        Returns:
            Tuple of (users_list, total_count)

        Raises:
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN:
            logger.warning(
                "Unauthorized user list attempt",
                extra={
                    "user_id": str(current_user.id),
                    "user_role": current_user.role.value
                }
            )
            raise InsufficientPermissionsError(
                "Only administrators can list users"
            )

        if include_deleted and current_user.role != UserRole.ADMIN:
            include_deleted = False

        logger.info(
            "Listing users",
            extra={
                "requested_by": str(current_user.id),
                "page": page,
                "page_size": page_size,
                "filters": {
                    "search": search,
                    "role": role.value if role else None,
                    "status": status.value if status else None,
                    "include_deleted": include_deleted
                }
            }
        )

        users, total = await execute_user_operation(
            db=db,
            operation="list_users",
            page=page,
            page_size=page_size,
            sort_by=sort_by,
            sort_order=sort_order,
            search=search,
            role=role,
            status=status,
            is_email_verified=is_email_verified,
            include_deleted=include_deleted,
            current_user_id=current_user.id
        )

        return users, total

    async def get_user_by_id(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str
    ) -> User:
        """
        Get user by ID

        Args:
            db: Database session
            current_user: User making the request
            user_id: ID of user to retrieve

        Returns:
            User object

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN and str(current_user.id) != str(user_id):
            raise InsufficientPermissionsError(
                "You can only view your own user profile"
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        return user

    async def create_user(
        self,
        db: AsyncSession,
        current_user: User,
        email: str,
        first_name: str,
        last_name: str,
        role: UserRole = UserRole.RFP_MANAGER,
        send_welcome_email: bool = True
    ) -> User:
        """
        Create new user with email activation

        Args:
            db: Database session
            current_user: User creating the new user (admin)
            email: User email address
            first_name: User first name
            last_name: User last name
            role: User role (default: RFP_MANAGER)
            send_welcome_email: Send welcome email with activation link

        Returns:
            Created user object

        Raises:
            InsufficientPermissionsError: If user lacks permission
            UserAlreadyExistsError: If email already exists
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can create users"
            )

        existing_user = await execute_user_operation(
            db=db,
            operation="get_by_email",
            email=email
        )

        if existing_user:
            raise UserAlreadyExistsError(
                f"User with email {email} already exists"
            )

        logger.info(
            "Creating new user",
            extra={
                "created_by": str(current_user.id),
                "email": email,
                "role": role.value
            }
        )

        user = await execute_user_operation(
            db=db,
            operation="create_user",
            email=email,
            first_name=first_name,
            last_name=last_name,
            role=role,
            status=UserStatus.INACTIVE
        )

        await execute_user_operation(
            db=db,
            operation="update_user",
            user_id=user.id,
            updated_by_user_id=current_user.id
        )

        await db.refresh(user)

        user, activation_token = await execute_user_operation(
            db=db,
            operation="set_activation_token",
            user_id=user.id,
            token_expires_hours=24
        )

        if send_welcome_email:
            activation_link = f"{settings.FRONTEND_URL}/activate?token={activation_token}"

            success = await self.email_service.send_welcome_email(
                to_email=user.email,
                user_name=f"{user.first_name} {user.last_name}",
                activation_link=activation_link
            )

            if success:
                logger.info(
                    "Welcome email sent",
                    extra={
                        "user_id": str(user.id),
                        "email": user.email
                    }
                )
            else:
                # CRITICAL: Email failure means user can't activate account
                # Must rollback user creation to maintain data consistency
                logger.error(
                    "Failed to send welcome email - rolling back user creation",
                    extra={
                        "user_id": str(user.id),
                        "email": user.email,
                        "created_by": str(current_user.id)
                    }
                )
                await db.rollback()
                raise ValueError(
                    f"Failed to send welcome email to {user.email}. "
                    "User creation aborted. Please verify email address and try again."
                )

        logger.info(
            "User created successfully",
            extra={
                "user_id": str(user.id),
                "email": user.email,
                "created_by": str(current_user.id)
            }
        )

        return user

    async def update_user(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None,
        role: Optional[UserRole] = None,
        status: Optional[UserStatus] = None
    ) -> User:
        """
        Update user information

        Args:
            db: Database session
            current_user: User making the update
            user_id: ID of user to update
            first_name: New first name (optional)
            last_name: New last name (optional)
            role: New role (optional)
            status: New status (optional)

        Returns:
            Updated user object

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can update users"
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        logger.info(
            "Updating user",
            extra={
                "user_id": str(user_id),
                "updated_by": str(current_user.id),
                "updates": {
                    "first_name": first_name,
                    "last_name": last_name,
                    "role": role.value if role else None,
                    "status": status.value if status else None
                }
            }
        )

        updated_user = await execute_user_operation(
            db=db,
            operation="update_user",
            user_id=user_id,
            updated_by_user_id=current_user.id,
            first_name=first_name,
            last_name=last_name,
            role=role,
            status=status
        )

        logger.info(
            "User updated successfully",
            extra={
                "user_id": str(user_id),
                "updated_by": str(current_user.id)
            }
        )

        return updated_user

    async def delete_user(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str
    ) -> User:
        """
        Soft delete user

        Args:
            db: Database session
            current_user: User performing the deletion
            user_id: ID of user to delete

        Returns:
            Deleted user object

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
            CannotDeleteSelfError: If trying to delete own account
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can delete users"
            )

        if str(current_user.id) == str(user_id):
            raise CannotDeleteSelfError(
                "You cannot delete your own account. Another administrator must perform this action."
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        logger.warning(
            "Deleting user",
            extra={
                "user_id": str(user_id),
                "deleted_by": str(current_user.id),
                "user_email": user.email
            }
        )

        deleted_user = await execute_user_operation(
            db=db,
            operation="soft_delete_user",
            user_id=user_id,
            deleted_by_user_id=current_user.id
        )

        logger.warning(
            "User deleted successfully",
            extra={
                "user_id": str(user_id),
                "deleted_by": str(current_user.id)
            }
        )

        return deleted_user

    async def restore_user(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str
    ) -> User:
        """
        Restore soft-deleted user

        Args:
            db: Database session
            current_user: User performing the restoration
            user_id: ID of user to restore

        Returns:
            Restored user object

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can restore users"
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        logger.info(
            "Restoring user",
            extra={
                "user_id": str(user_id),
                "restored_by": str(current_user.id)
            }
        )

        restored_user = await execute_user_operation(
            db=db,
            operation="restore_user",
            user_id=user_id,
            restored_by_user_id=current_user.id
        )

        logger.info(
            "User restored successfully",
            extra={
                "user_id": str(user_id),
                "restored_by": str(current_user.id)
            }
        )

        return restored_user

    async def activate_user_by_token(
        self,
        db: AsyncSession,
        token: str
    ) -> User:
        """
        Activate user account via email activation token

        Args:
            db: Database session
            token: Activation token from email link

        Returns:
            Activated user object

        Raises:
            InvalidActivationTokenError: If token is invalid
            ActivationTokenExpiredError: If token has expired
        """
        logger.info(
            "Attempting user activation",
            extra={"token_preview": token[:10] + "..."}
        )

        user = await execute_user_operation(
            db=db,
            operation="verify_activation_token",
            token=token
        )

        if not user:
            # (verify_activation_token returns None for both cases)
            raise InvalidActivationTokenError(
                "Invalid activation token. Please request a new activation link."
            )

        logger.info(
            "User activated successfully",
            extra={
                "user_id": str(user.id),
                "email": user.email
            }
        )

        return user

    async def resend_activation_email(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str
    ) -> bool:
        """
        Resend activation email to user

        Args:
            db: Database session
            current_user: Admin performing the action
            user_id: ID of user to resend email to

        Returns:
            True if email sent successfully

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can resend activation emails"
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        user, activation_token = await execute_user_operation(
            db=db,
            operation="set_activation_token",
            user_id=user.id,
            token_expires_hours=24
        )

        activation_link = f"{settings.FRONTEND_URL}/activate?token={activation_token}"

        success = await self.email_service.send_activation_reminder(
            to_email=user.email,
            user_name=f"{user.first_name} {user.last_name}",
            activation_link=activation_link
        )

        if success:
            logger.info(
                "Activation email resent",
                extra={
                    "user_id": str(user.id),
                    "email": user.email,
                    "requested_by": str(current_user.id)
                }
            )
        else:
            logger.warning(
                "Failed to resend activation email",
                extra={
                    "user_id": str(user.id),
                    "email": user.email
                }
            )

        return success

    async def manually_verify_email(
        self,
        db: AsyncSession,
        current_user: User,
        user_id: UUID | str
    ) -> User:
        """
        Manually verify user's email (admin action)

        Args:
            db: Database session
            current_user: Admin performing the action
            user_id: ID of user to verify

        Returns:
            Updated user object

        Raises:
            UserNotFoundError: If user doesn't exist
            InsufficientPermissionsError: If user lacks permission
        """
        if current_user.role != UserRole.ADMIN:
            raise InsufficientPermissionsError(
                "Only administrators can manually verify emails"
            )

        user = await execute_user_operation(
            db=db,
            operation="get_by_id",
            user_id=user_id
        )

        if not user:
            raise UserNotFoundError(f"User with ID {user_id} not found")

        logger.info(
            "Manually verifying user email",
            extra={
                "user_id": str(user_id),
                "verified_by": str(current_user.id)
            }
        )

        verified_user = await execute_user_operation(
            db=db,
            operation="mark_email_verified",
            user_id=user_id,
            verified_by_user_id=current_user.id
        )

        logger.info(
            "Email manually verified",
            extra={
                "user_id": str(user_id),
                "verified_by": str(current_user.id)
            }
        )

        return verified_user


_user_service: Optional[UserService] = None


def get_user_service() -> UserService:
    """
    Get singleton user service instance

    Returns:
        UserService instance
    """
    global _user_service
    if _user_service is None:
        _user_service = UserService()
    return _user_service
