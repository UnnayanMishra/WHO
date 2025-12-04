"""
User Repository - Unified Operation Pattern

Purpose:
    Single function to handle ALL user database operations

    Instead of multiple methods (get_by_email, update_user, etc.),
    this repository uses ONE function with an operation parameter.

    This was explicitly requested to simplify the repository layer.

AI Context:
    All user-related database queries go through execute_user_operation().
    Operation parameter determines what database action to perform.

    Benefits:
    - Single entry point for all user operations
    - Consistent error handling and logging
    - Easy to add new operations (just add to match statement)
    - Clear audit trail in logs

Usage:
    from app.db.repositories import execute_user_operation

    # Get user by email
    user = await execute_user_operation(
        db=db,
        operation="get_by_email",
        email="user@who.int"
    )

    # Update last login
    await execute_user_operation(
        db=db,
        operation="update_last_login",
        user_id="uuid",
        login_time=datetime.utcnow()
    )

Supported Operations:
    - get_by_id: Get user by UUID
    - get_by_email: Get user by email address
    - get_by_azure_id: Get user by Azure AD object ID
    - create_user: Create new user
    - update_last_login: Update last_login_at timestamp
    - increment_failed_login: Increment failed login counter
    - reset_failed_login: Reset failed login counter
    - lock_user: Lock user account
    - unlock_user: Unlock user account
    - update_role: Update user role
    - update_status: Update user status
    - update_azure_id: Link Azure AD object ID
    - list_users: List users with pagination, filtering, and sorting
    - update_user: Update user fields (name, role, status)
    - soft_delete_user: Soft delete user (set deleted_at)
    - restore_user: Restore soft-deleted user (clear deleted_at)
    - set_activation_token: Generate and set email activation token
    - verify_activation_token: Verify and consume activation token
    - mark_email_verified: Mark user's email as verified
"""

from typing import Optional, Dict, Any, List, Tuple
from datetime import datetime, timedelta
from uuid import UUID
import logging
import secrets
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func, or_, and_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.models.user import User, UserRole, UserStatus
from app.core.config import settings
from app.core.exceptions import UserAlreadyExistsError

logger = logging.getLogger("rfp_tool.repository.user")


async def execute_user_operation(
    db: AsyncSession,
    operation: str,
    **kwargs
) -> Optional[User | bool | Dict[str, Any]]:
    """
    Execute user database operation

    This is the UNIFIED entry point for all user database operations.
    Instead of multiple repository methods, we use one function with
    an operation parameter.

    Args:
        db: SQLAlchemy async session
        operation: Operation name (see docstring for supported operations)
        **kwargs: Operation-specific parameters

    Returns:
        Depends on operation:
        - Query operations: User object or None
        - Update operations: Updated User object
        - Boolean operations: True/False

    Raises:
        ValueError: If operation is unknown or required params missing
        SQLAlchemyError: If database operation fails

    AI Notes:
        - All operations logged in local/dev environments
        - Database errors caught and logged with full context
        - Returns None for not found (doesn't raise exception)
        - IntegrityError handled for duplicate emails/azure_ids

    Operation-Specific Parameters:
        get_by_id: user_id (UUID or str)
        get_by_email: email (str)
        get_by_azure_id: azure_ad_object_id (str)
        create_user: email, first_name, last_name, role (optional), azure_ad_object_id (optional)
        update_last_login: user_id, login_time (optional, defaults to now)
        increment_failed_login: user_id
        reset_failed_login: user_id
        lock_user: user_id, locked_until (optional)
        unlock_user: user_id
        update_role: user_id, role
        update_status: user_id, status
        update_azure_id: user_id, azure_ad_object_id

    Example Usage:
        # Get user by email
        user = await execute_user_operation(
            db=db,
            operation="get_by_email",
            email="john.doe@who.int"
        )

        # Update last login
        user = await execute_user_operation(
            db=db,
            operation="update_last_login",
            user_id=user.id
        )

        # Lock user account for 30 minutes
        from datetime import timedelta
        locked_until = datetime.utcnow() + timedelta(minutes=30)
        await execute_user_operation(
            db=db,
            operation="lock_user",
            user_id=user.id,
            locked_until=locked_until
        )
    """
    try:
        if settings.ENVIRONMENT == "local":
            logger.debug(
                f"Executing user operation: {operation}",
                extra={
                    "operation": operation,
                    "params": {k: v for k, v in kwargs.items() if k not in ["password", "token"]}
                }
            )

        # Match operation to handler
        # AI Note: Python 3.10+ match statement for clean operation routing
        match operation:
            # Query Operations
            case "get_by_id":
                return await _get_user_by_id(db, **kwargs)

            case "get_by_email":
                return await _get_user_by_email(db, **kwargs)

            case "get_by_azure_id":
                return await _get_user_by_azure_id(db, **kwargs)

            # Create Operation
            case "create_user":
                return await _create_user(db, **kwargs)

            # Login Operations
            case "update_last_login":
                return await _update_last_login(db, **kwargs)

            case "increment_failed_login":
                return await _increment_failed_login(db, **kwargs)

            case "reset_failed_login":
                return await _reset_failed_login(db, **kwargs)

            # Lock Operations
            case "lock_user":
                return await _lock_user(db, **kwargs)

            case "unlock_user":
                return await _unlock_user(db, **kwargs)

            # Update Operations
            case "update_role":
                return await _update_user_role(db, **kwargs)

            case "update_status":
                return await _update_user_status(db, **kwargs)

            case "update_azure_id":
                return await _update_azure_id(db, **kwargs)

            # User Management Operations
            case "list_users":
                return await _list_users(db, **kwargs)

            case "update_user":
                return await _update_user(db, **kwargs)

            case "soft_delete_user":
                return await _soft_delete_user(db, **kwargs)

            case "restore_user":
                return await _restore_user(db, **kwargs)

            case "set_activation_token":
                return await _set_activation_token(db, **kwargs)

            case "verify_activation_token":
                return await _verify_activation_token(db, **kwargs)

            case "mark_email_verified":
                return await _mark_email_verified(db, **kwargs)

            # Unknown Operation
            case _:
                logger.error(
                    f"Unknown operation: {operation}",
                    extra={"operation": operation, "available_operations": [
                        "get_by_id", "get_by_email", "get_by_azure_id",
                        "create_user", "update_last_login", "increment_failed_login",
                        "reset_failed_login", "lock_user", "unlock_user",
                        "update_role", "update_status", "update_azure_id",
                        "list_users", "update_user", "soft_delete_user", "restore_user",
                        "set_activation_token", "verify_activation_token", "mark_email_verified"
                    ]}
                )
                raise ValueError(f"Unknown operation: {operation}")

    except ValueError:
        # Re-raise ValueError (unknown operation or missing params)
        raise

    except SQLAlchemyError as e:
        logger.error(
            f"Database error in operation: {operation}",
            extra={
                "operation": operation,
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise

    except Exception as e:
        logger.error(
            f"Unexpected error in operation: {operation}",
            extra={
                "operation": operation,
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise


# ============================================================================
# Private Helper Functions
# AI Note: These are implementation details, not exported
# ============================================================================

async def _get_user_by_id(db: AsyncSession, user_id: UUID | str) -> Optional[User]:
    """Get user by UUID"""
    if not user_id:
        raise ValueError("user_id is required")

    result = await db.execute(
        select(User).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()

    if settings.ENVIRONMENT == "local":
        logger.debug(
            "Get user by ID",
            extra={"user_id": str(user_id), "found": user is not None}
        )

    return user


async def _get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    """Get user by email address"""
    if not email:
        raise ValueError("email is required")

    # Normalize email to lowercase
    email = email.lower().strip()

    result = await db.execute(
        select(User).where(User.email == email)
    )
    user = result.scalar_one_or_none()

    if settings.ENVIRONMENT == "local":
        logger.debug(
            "Get user by email",
            extra={"email": email, "found": user is not None}
        )

    return user


async def _get_user_by_azure_id(db: AsyncSession, azure_ad_object_id: str) -> Optional[User]:
    """Get user by Azure AD object ID"""
    if not azure_ad_object_id:
        raise ValueError("azure_ad_object_id is required")

    result = await db.execute(
        select(User).where(User.azure_ad_object_id == azure_ad_object_id)
    )
    user = result.scalar_one_or_none()

    if settings.ENVIRONMENT == "local":
        logger.debug(
            "Get user by Azure AD object ID",
            extra={"azure_ad_object_id": azure_ad_object_id, "found": user is not None}
        )

    return user


async def _create_user(
    db: AsyncSession,
    email: str,
    first_name: str,
    last_name: str,
    role: UserRole = UserRole.RFP_MANAGER,
    azure_ad_object_id: Optional[str] = None,
    status: UserStatus = UserStatus.INACTIVE
) -> User:
    """Create new user"""
    if not email or not first_name or not last_name:
        raise ValueError("email, first_name, and last_name are required")

    # Normalize email
    email = email.lower().strip()

    try:
        user = User(
            email=email,
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            role=role,
            azure_ad_object_id=azure_ad_object_id,
            status=status
        )

        db.add(user)
        await db.commit()
        await db.refresh(user)

        logger.info(
            "User created",
            extra={
                "user_id": str(user.id),
                "email": email,
                "role": role.value,
                "has_azure_id": azure_ad_object_id is not None
            }
        )

        return user

    except IntegrityError as e:
        await db.rollback()
        logger.warning(
            "User creation failed - duplicate email or Azure ID",
            extra={"email": email, "azure_ad_object_id": azure_ad_object_id}
        )
        raise UserAlreadyExistsError(f"User with email {email} or Azure ID already exists")


async def _update_last_login(
    db: AsyncSession,
    user_id: UUID | str,
    login_time: Optional[datetime] = None
) -> User:
    """Update user's last login timestamp"""
    if not user_id:
        raise ValueError("user_id is required")

    login_time = login_time or datetime.utcnow()

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(last_login_at=login_time, updated_at=datetime.utcnow())
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user and settings.ENVIRONMENT == "local":
        logger.debug(
            "Last login updated",
            extra={"user_id": str(user_id), "login_time": login_time.isoformat()}
        )

    return user


async def _increment_failed_login(db: AsyncSession, user_id: UUID | str) -> User:
    """Increment failed login attempts counter"""
    if not user_id:
        raise ValueError("user_id is required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            failed_login_attempts=User.failed_login_attempts + 1,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user and settings.ENVIRONMENT == "local":
        logger.debug(
            "Failed login incremented",
            extra={
                "user_id": str(user_id),
                "failed_attempts": user.failed_login_attempts
            }
        )

    return user


async def _reset_failed_login(db: AsyncSession, user_id: UUID | str) -> User:
    """Reset failed login attempts counter"""
    if not user_id:
        raise ValueError("user_id is required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            failed_login_attempts=0,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user and settings.ENVIRONMENT == "local":
        logger.debug(
            "Failed login counter reset",
            extra={"user_id": str(user_id)}
        )

    return user


async def _lock_user(
    db: AsyncSession,
    user_id: UUID | str,
    locked_until: Optional[datetime] = None
) -> User:
    """Lock user account"""
    if not user_id:
        raise ValueError("user_id is required")

    # Default: lock for 30 minutes
    from datetime import timedelta
    locked_until = locked_until or (datetime.utcnow() + timedelta(minutes=30))

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            is_locked=True,
            locked_until=locked_until,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.warning(
            "User account locked",
            extra={
                "user_id": str(user_id),
                "locked_until": locked_until.isoformat()
            }
        )

    return user


async def _unlock_user(db: AsyncSession, user_id: UUID | str) -> User:
    """Unlock user account"""
    if not user_id:
        raise ValueError("user_id is required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            is_locked=False,
            locked_until=None,
            failed_login_attempts=0,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "User account unlocked",
            extra={"user_id": str(user_id)}
        )

    return user


async def _update_user_role(
    db: AsyncSession,
    user_id: UUID | str,
    role: UserRole
) -> User:
    """Update user role"""
    if not user_id or not role:
        raise ValueError("user_id and role are required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(role=role, updated_at=datetime.utcnow())
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "User role updated",
            extra={"user_id": str(user_id), "new_role": role.value}
        )

    return user


async def _update_user_status(
    db: AsyncSession,
    user_id: UUID | str,
    status: UserStatus
) -> User:
    """Update user status"""
    if not user_id or not status:
        raise ValueError("user_id and status are required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(status=status, updated_at=datetime.utcnow())
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "User status updated",
            extra={"user_id": str(user_id), "new_status": status.value}
        )

    return user


async def _update_azure_id(
    db: AsyncSession,
    user_id: UUID | str,
    azure_ad_object_id: str
) -> User:
    """Link Azure AD object ID to user"""
    if not user_id or not azure_ad_object_id:
        raise ValueError("user_id and azure_ad_object_id are required")

    try:
        result = await db.execute(
            update(User)
            .where(User.id == user_id)
            .values(
                azure_ad_object_id=azure_ad_object_id,
                updated_at=datetime.utcnow()
            )
            .returning(User)
        )
        await db.commit()

        user = result.scalar_one_or_none()

        if user:
            logger.info(
                "Azure AD object ID linked to user",
                extra={
                    "user_id": str(user_id),
                    "azure_ad_object_id": azure_ad_object_id
                }
            )

        return user

    except IntegrityError:
        await db.rollback()
        logger.warning(
            "Azure AD object ID already linked to another user",
            extra={"azure_ad_object_id": azure_ad_object_id}
        )
        raise ValueError(f"Azure AD object ID {azure_ad_object_id} already linked to another user")


async def _list_users(
    db: AsyncSession,
    page: int = 1,
    page_size: int = 20,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    search: Optional[str] = None,
    role: Optional[UserRole] = None,
    status: Optional[UserStatus] = None,
    is_email_verified: Optional[bool] = None,
    include_deleted: bool = False,
    current_user_id: Optional[UUID | str] = None
) -> Tuple[List[User], int]:
    """
    List users with pagination, filtering, and sorting

    Args:
        db: SQLAlchemy async session
        page: Page number (1-indexed)
        page_size: Number of items per page (max 100)
        sort_by: Field to sort by (created_at, email, role, etc.)
        sort_order: Sort direction (asc or desc)
        search: Search term for name or email (case-insensitive)
        role: Filter by role
        status: Filter by status
        is_email_verified: Filter by email verification status
        include_deleted: Include soft-deleted users
        current_user_id: ID of current user (for audit tracking)

    Returns:
        Tuple of (users_list, total_count)
    """
    query = select(User)

    # Apply filters
    conditions = []

    # Exclude deleted users unless explicitly requested
    if not include_deleted:
        conditions.append(User.deleted_at.is_(None))

    # Search filter (name or email)
    if search:
        search_term = f"%{search.lower()}%"
        conditions.append(
            or_(
                func.lower(User.first_name).like(search_term),
                func.lower(User.last_name).like(search_term),
                func.lower(User.email).like(search_term)
            )
        )

    if role:
        conditions.append(User.role == role)

    if status:
        conditions.append(User.status == status)

    # Email verification filter
    if is_email_verified is not None:
        conditions.append(User.is_email_verified == is_email_verified)

    if conditions:
        query = query.where(and_(*conditions))

    # Get total count (before pagination)
    count_query = select(func.count()).select_from(User)
    if conditions:
        count_query = count_query.where(and_(*conditions))

    count_result = await db.execute(count_query)
    total = count_result.scalar()

    # Apply sorting with whitelist validation (prevent SQL injection)
    # AI Note: Whitelist prevents Python introspection via __class__, __mapper__, etc.
    ALLOWED_SORT_FIELDS = {
        'created_at', 'updated_at', 'email', 'first_name',
        'last_name', 'role', 'status', 'last_login_at'
    }

    if sort_by not in ALLOWED_SORT_FIELDS:
        logger.warning(
            f"Invalid sort_by parameter rejected",
            extra={"requested": sort_by, "allowed": list(ALLOWED_SORT_FIELDS)}
        )
        sort_by = 'created_at'  # Default to safe value

    sort_column = getattr(User, sort_by)
    if sort_order.lower() == "desc":
        query = query.order_by(sort_column.desc())
    else:
        query = query.order_by(sort_column.asc())

    # Apply pagination
    offset = (page - 1) * page_size
    query = query.limit(page_size).offset(offset)

    # Execute query
    result = await db.execute(query)
    users = result.scalars().all()

    if settings.ENVIRONMENT == "local":
        logger.debug(
            "List users",
            extra={
                "page": page,
                "page_size": page_size,
                "total": total,
                "returned": len(users),
                "filters": {
                    "search": search,
                    "role": role.value if role else None,
                    "status": status.value if status else None,
                    "is_email_verified": is_email_verified,
                    "include_deleted": include_deleted
                }
            }
        )

    return list(users), total


async def _update_user(
    db: AsyncSession,
    user_id: UUID | str,
    updated_by_user_id: UUID | str,
    first_name: Optional[str] = None,
    last_name: Optional[str] = None,
    role: Optional[UserRole] = None,
    status: Optional[UserStatus] = None
) -> User:
    """
    Update user fields

    Args:
        db: SQLAlchemy async session
        user_id: ID of user to update
        updated_by_user_id: ID of user performing the update
        first_name: New first name (optional)
        last_name: New last name (optional)
        role: New role (optional)
        status: New status (optional)

    Returns:
        Updated user object
    """
    if not user_id or not updated_by_user_id:
        raise ValueError("user_id and updated_by_user_id are required")

    # Build update values dict (only include provided fields)
    update_values = {
        "updated_by": updated_by_user_id,
        "updated_at": datetime.utcnow()
    }

    if first_name is not None:
        update_values["first_name"] = first_name.strip()

    if last_name is not None:
        update_values["last_name"] = last_name.strip()

    if role is not None:
        update_values["role"] = role

    if status is not None:
        update_values["status"] = status

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(**update_values)
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "User updated",
            extra={
                "user_id": str(user_id),
                "updated_by": str(updated_by_user_id),
                "fields_updated": [k for k in update_values.keys() if k not in ["updated_by", "updated_at"]]
            }
        )

    return user


async def _soft_delete_user(
    db: AsyncSession,
    user_id: UUID | str,
    deleted_by_user_id: UUID | str
) -> User:
    """
    Soft delete user (set deleted_at timestamp)

    Args:
        db: SQLAlchemy async session
        user_id: ID of user to delete
        deleted_by_user_id: ID of user performing the deletion

    Returns:
        Deleted user object
    """
    if not user_id or not deleted_by_user_id:
        raise ValueError("user_id and deleted_by_user_id are required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            deleted_at=datetime.utcnow(),
            updated_by=deleted_by_user_id,
            updated_at=datetime.utcnow(),
            status=UserStatus.INACTIVE  # Set to inactive when deleted
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.warning(
            "User soft-deleted",
            extra={
                "user_id": str(user_id),
                "deleted_by": str(deleted_by_user_id)
            }
        )

    return user


async def _restore_user(
    db: AsyncSession,
    user_id: UUID | str,
    restored_by_user_id: UUID | str
) -> User:
    """
    Restore soft-deleted user (clear deleted_at)

    Args:
        db: SQLAlchemy async session
        user_id: ID of user to restore
        restored_by_user_id: ID of user performing the restoration

    Returns:
        Restored user object
    """
    if not user_id or not restored_by_user_id:
        raise ValueError("user_id and restored_by_user_id are required")

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            deleted_at=None,
            updated_by=restored_by_user_id,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "User restored",
            extra={
                "user_id": str(user_id),
                "restored_by": str(restored_by_user_id)
            }
        )

    return user


async def _set_activation_token(
    db: AsyncSession,
    user_id: UUID | str,
    token_expires_hours: int = 24
) -> Tuple[User, str]:
    """
    Generate and set email activation token

    Args:
        db: SQLAlchemy async session
        user_id: ID of user
        token_expires_hours: Hours until token expires (default 24)

    Returns:
        Tuple of (user, activation_token)
    """
    if not user_id:
        raise ValueError("user_id is required")

    # Generate secure random token (64 characters)
    activation_token = secrets.token_urlsafe(48)
    expires_at = datetime.utcnow() + timedelta(hours=token_expires_hours)

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            activation_token=activation_token,
            activation_token_expires=expires_at,
            updated_at=datetime.utcnow()
        )
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "Activation token set",
            extra={
                "user_id": str(user_id),
                "expires_at": expires_at.isoformat()
            }
        )

    return user, activation_token


async def _verify_activation_token(
    db: AsyncSession,
    token: str
) -> Optional[User]:
    """
    Verify and consume activation token

    Args:
        db: SQLAlchemy async session
        token: Activation token to verify

    Returns:
        User object if token valid and not expired, None otherwise
    """
    if not token:
        raise ValueError("token is required")

    # Find user by token
    result = await db.execute(
        select(User).where(User.activation_token == token)
    )
    user = result.scalar_one_or_none()

    if not user:
        logger.warning("Activation token not found", extra={"token": token[:10] + "..."})
        return None

    # Check if token expired
    if user.activation_token_expires and user.activation_token_expires < datetime.utcnow():
        logger.warning(
            "Activation token expired",
            extra={
                "user_id": str(user.id),
                "expired_at": user.activation_token_expires.isoformat()
            }
        )
        return None

    # Token is valid - clear it and mark email as verified
    await db.execute(
        update(User)
        .where(User.id == user.id)
        .values(
            activation_token=None,
            activation_token_expires=None,
            is_email_verified=True,
            status=UserStatus.ACTIVE,  # Activate user on email verification
            updated_at=datetime.utcnow()
        )
    )
    await db.commit()

    # Refresh user to get updated values
    await db.refresh(user)

    logger.info(
        "Email verified via activation token",
        extra={"user_id": str(user.id), "email": user.email}
    )

    return user


async def _mark_email_verified(
    db: AsyncSession,
    user_id: UUID | str,
    verified_by_user_id: Optional[UUID | str] = None
) -> User:
    """
    Mark user's email as verified (admin action)

    Args:
        db: SQLAlchemy async session
        user_id: ID of user
        verified_by_user_id: ID of admin performing the action (optional)

    Returns:
        Updated user object
    """
    if not user_id:
        raise ValueError("user_id is required")

    update_values = {
        "is_email_verified": True,
        "activation_token": None,
        "activation_token_expires": None,
        "updated_at": datetime.utcnow()
    }

    if verified_by_user_id:
        update_values["updated_by"] = verified_by_user_id

    result = await db.execute(
        update(User)
        .where(User.id == user_id)
        .values(**update_values)
        .returning(User)
    )
    await db.commit()

    user = result.scalar_one_or_none()

    if user:
        logger.info(
            "Email marked as verified",
            extra={
                "user_id": str(user_id),
                "verified_by": str(verified_by_user_id) if verified_by_user_id else "system"
            }
        )

    return user
