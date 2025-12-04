"""
Custom Exceptions and FastAPI Exception Handlers

Purpose:
    Application-specific exceptions and HTTP error response handlers

    Provides:
    - Custom exception classes for business logic errors
    - FastAPI exception handlers for consistent error responses
    - Logging integration for all exceptions

AI Context:
    These exceptions are raised by services and repositories.
    FastAPI exception handlers catch them and return proper HTTP responses.

    Error Response Format:
    {
        "detail": "Human-readable error message",
        "error_code": "MACHINE_READABLE_CODE",
        "timestamp": "2025-01-05T10:30:00Z"
    }

Usage:
    from app.core.exceptions import (
        UserNotFoundError,
        UserInactiveError,
        UserAlreadyExistsError,
        InvalidActivationTokenError,
        ActivationTokenExpiredError,
        CannotDeleteSelfError,
        InsufficientPermissionsError,
        InvalidTokenError
    )

    # In service
    if not user:
        raise UserNotFoundError(f"User with email {email} not found")

    if existing_user:
        raise UserAlreadyExistsError(f"User with email {email} already exists")

    # In main.py
    from app.core.exceptions import register_exception_handlers
    register_exception_handlers(app)
"""

from datetime import datetime
from typing import Dict, Any
import logging
from fastapi import Request, status
from fastapi.responses import JSONResponse

logger = logging.getLogger("rfp_tool.exceptions")


# ============================================================================
# Custom Exception Classes
# ============================================================================

class UserNotFoundError(Exception):
    """
    Raised when user lookup fails

    HTTP Status: 403 Forbidden
    Error Code: USER_NOT_FOUND

    Scenarios:
    - User not found by email
    - User not found by ID
    - User not found by Azure AD object ID

    AI Notes:
        403 instead of 404 to avoid leaking user existence
        Used for pre-registration checks
    """
    pass


class UserInactiveError(Exception):
    """
    Raised when user account is inactive

    HTTP Status: 403 Forbidden
    Error Code: USER_INACTIVE

    Scenarios:
    - User status is INACTIVE
    - User not yet activated by admin
    - User deactivated by admin

    AI Notes:
        Prevents login for inactive users
        Admin must reactivate account
    """
    pass


class UserLockedError(Exception):
    """
    Raised when user account is locked

    HTTP Status: 403 Forbidden
    Error Code: ACCOUNT_LOCKED

    Scenarios:
    - Too many failed login attempts (5+)
    - Account locked for 30 minutes
    - Automatic unlock after timeout

    AI Notes:
        Includes locked_until timestamp in response
        Client can show "try again in X minutes"
    """

    def __init__(self, message: str, locked_until: datetime = None):
        super().__init__(message)
        self.locked_until = locked_until


class InvalidTokenError(Exception):
    """
    Raised when JWT token is invalid

    HTTP Status: 401 Unauthorized
    Error Code: INVALID_TOKEN

    Scenarios:
    - Token signature invalid
    - Token expired
    - Token malformed
    - Token missing required claims

    AI Notes:
        Client should redirect to login
        Do not retry with same token
    """
    pass


class TokenBlacklistedError(Exception):
    """
    Raised when token has been blacklisted (logged out)

    HTTP Status: 401 Unauthorized
    Error Code: TOKEN_BLACKLISTED

    Scenarios:
    - User logged out (token revoked)
    - Attempted to use blacklisted token
    - Token manually revoked by admin

    AI Notes:
        Client should redirect to login
        Token cannot be un-blacklisted
    """
    pass


class SSOUnavailableError(Exception):
    """
    Raised when SSO service (Azure AD) is unreachable

    HTTP Status: 503 Service Unavailable
    Error Code: SSO_UNAVAILABLE

    Scenarios:
    - Azure AD endpoint down
    - Network timeout
    - Cannot fetch public keys

    AI Notes:
        Temporary error - client should retry
        Not a client-side error
    """
    pass


class InsufficientPermissionsError(Exception):
    """
    Raised when user lacks required permissions

    HTTP Status: 403 Forbidden
    Error Code: INSUFFICIENT_PERMISSIONS

    Scenarios:
    - Non-admin trying to access admin endpoint
    - User trying to access other user's data
    - Role-based access control (RBAC) violation

    AI Notes:
        Different from 401 (user is authenticated)
        User is who they claim, but lacks permission
    """
    pass


class NotFoundException(Exception):
    """
    Raised when a requested resource is not found

    HTTP Status: 404 Not Found
    Error Code: NOT_FOUND

    Scenarios:
    - Project not found
    - Resource not found by ID
    - Entity does not exist

    AI Notes:
        Generic not found exception for any resource type
    """
    pass


class ForbiddenException(Exception):
    """
    Raised when user is forbidden from accessing a resource

    HTTP Status: 403 Forbidden
    Error Code: FORBIDDEN

    Scenarios:
    - User not member of project
    - User lacks required role
    - Access denied due to business rules

    AI Notes:
        Generic forbidden exception for any access control violation
    """
    pass


class BadRequestException(Exception):
    """
    Raised when request validation fails or business rules violated

    HTTP Status: 400 Bad Request
    Error Code: BAD_REQUEST

    Scenarios:
    - Invalid input data
    - Business rule validation failure
    - Constraint violation

    AI Notes:
        Generic bad request exception for validation errors
    """
    pass


class StorageUploadError(Exception):
    """
    Raised when file upload to Azure Storage fails

    HTTP Status: 500 Internal Server Error
    Error Code: STORAGE_UPLOAD_ERROR

    Scenarios:
    - Azure Storage unavailable
    - Network timeout during upload
    - Storage quota exceeded
    - Upload failed after retries

    AI Notes:
        Indicates infrastructure problem, not client error
        Client should show generic error, not Azure details
    """
    pass


class StorageDownloadError(Exception):
    """
    Raised when file download from Azure Storage fails

    HTTP Status: 500 Internal Server Error (or 404 if file not found)
    Error Code: STORAGE_DOWNLOAD_ERROR

    Scenarios:
    - Azure Storage unavailable
    - File not found in storage
    - Network timeout during download

    AI Notes:
        May indicate file was deleted from storage but not DB
    """
    pass


class StorageDeleteError(Exception):
    """
    Raised when file deletion from Azure Storage fails

    HTTP Status: 500 Internal Server Error
    Error Code: STORAGE_DELETE_ERROR

    Scenarios:
    - Azure Storage unavailable
    - Permission denied
    - Network timeout

    AI Notes:
        Soft delete in DB may succeed even if storage delete fails
    """
    pass


class UserAlreadyExistsError(Exception):
    """
    Raised when attempting to create a user that already exists

    HTTP Status: 409 Conflict
    Error Code: USER_ALREADY_EXISTS

    Scenarios:
    - Email already registered
    - Azure AD Object ID already exists
    - Duplicate user creation attempt

    AI Notes:
        Used during user registration/creation
        Client should prompt to use existing account
    """
    pass


class InvalidActivationTokenError(Exception):
    """
    Raised when email activation token is invalid

    HTTP Status: 400 Bad Request
    Error Code: INVALID_ACTIVATION_TOKEN

    Scenarios:
    - Token doesn't match database record
    - Token format is incorrect
    - Token doesn't exist

    AI Notes:
        User may need to request a new activation link
        Token is one-time use
    """
    pass


class ActivationTokenExpiredError(Exception):
    """
    Raised when email activation token has expired

    HTTP Status: 400 Bad Request
    Error Code: ACTIVATION_TOKEN_EXPIRED

    Scenarios:
    - Token was valid but expired (24 hours)
    - User delayed clicking activation link
    - Token already used

    AI Notes:
        Client should offer to resend activation email
        Admin can manually activate user as alternative
    """
    pass


class CannotDeleteSelfError(Exception):
    """
    Raised when user tries to delete their own account

    HTTP Status: 400 Bad Request
    Error Code: CANNOT_DELETE_SELF

    Scenarios:
    - Admin trying to delete their own account
    - Self-deletion prevention
    - Prevents orphaning system records

    AI Notes:
        Another admin must delete the user
        Prevents accidental lockout
    """
    pass


# ============================================================================
# FastAPI Exception Handlers
# ============================================================================

async def user_not_found_handler(request: Request, exc: UserNotFoundError) -> JSONResponse:
    """
    Handle UserNotFoundError

    Returns 403 Forbidden with error details
    """
    logger.warning(
        "User not found",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={
            "detail": str(exc) or "User not found",
            "error_code": "USER_NOT_FOUND",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def user_inactive_handler(request: Request, exc: UserInactiveError) -> JSONResponse:
    """
    Handle UserInactiveError

    Returns 403 Forbidden with error details
    """
    logger.warning(
        "Inactive user access attempt",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={
            "detail": str(exc) or "User account is inactive",
            "error_code": "USER_INACTIVE",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def user_locked_handler(request: Request, exc: UserLockedError) -> JSONResponse:
    """
    Handle UserLockedError

    Returns 403 Forbidden with lock details
    """
    logger.warning(
        "Locked user access attempt",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc),
            "locked_until": exc.locked_until.isoformat() if exc.locked_until else None
        }
    )

    response_content = {
        "detail": str(exc) or "Account is locked",
        "error_code": "ACCOUNT_LOCKED",
        "timestamp": datetime.utcnow().isoformat()
    }

    # Include locked_until if available
    if exc.locked_until:
        response_content["locked_until"] = exc.locked_until.isoformat()
        remaining_seconds = (exc.locked_until - datetime.utcnow()).total_seconds()
        response_content["remaining_seconds"] = max(0, int(remaining_seconds))

    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content=response_content
    )


async def invalid_token_handler(request: Request, exc: InvalidTokenError) -> JSONResponse:
    """
    Handle InvalidTokenError

    Returns 401 Unauthorized with error details
    """
    logger.warning(
        "Invalid token",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={
            "detail": str(exc) or "Invalid or expired token",
            "error_code": "INVALID_TOKEN",
            "timestamp": datetime.utcnow().isoformat()
        },
        headers={"WWW-Authenticate": "Bearer"}
    )


async def token_blacklisted_handler(request: Request, exc: TokenBlacklistedError) -> JSONResponse:
    """
    Handle TokenBlacklistedError

    Returns 401 Unauthorized with error details
    """
    logger.warning(
        "Blacklisted token used",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={
            "detail": str(exc) or "Token has been revoked",
            "error_code": "TOKEN_BLACKLISTED",
            "timestamp": datetime.utcnow().isoformat()
        },
        headers={"WWW-Authenticate": "Bearer"}
    )


async def sso_unavailable_handler(request: Request, exc: SSOUnavailableError) -> JSONResponse:
    """
    Handle SSOUnavailableError

    Returns 503 Service Unavailable
    """
    logger.error(
        "SSO service unavailable",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": str(exc) or "Authentication service temporarily unavailable",
            "error_code": "SSO_UNAVAILABLE",
            "timestamp": datetime.utcnow().isoformat(),
            "retry_after": 60  # Suggest retry after 60 seconds
        },
        headers={"Retry-After": "60"}
    )


async def insufficient_permissions_handler(request: Request, exc: InsufficientPermissionsError) -> JSONResponse:
    """
    Handle InsufficientPermissionsError

    Returns 403 Forbidden
    """
    logger.warning(
        "Insufficient permissions",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={
            "detail": str(exc) or "You do not have permission to access this resource",
            "error_code": "INSUFFICIENT_PERMISSIONS",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def not_found_handler(request: Request, exc: NotFoundException) -> JSONResponse:
    """
    Handle NotFoundException

    Returns 404 Not Found
    """
    logger.warning(
        "Resource not found",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_404_NOT_FOUND,
        content={
            "detail": str(exc) or "Resource not found",
            "error_code": "NOT_FOUND",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def forbidden_handler(request: Request, exc: ForbiddenException) -> JSONResponse:
    """
    Handle ForbiddenException

    Returns 403 Forbidden
    """
    logger.warning(
        "Access forbidden",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={
            "detail": str(exc) or "Access forbidden",
            "error_code": "FORBIDDEN",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def bad_request_handler(request: Request, exc: BadRequestException) -> JSONResponse:
    """
    Handle BadRequestException

    Returns 400 Bad Request
    """
    logger.warning(
        "Bad request",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": str(exc) or "Bad request",
            "error_code": "BAD_REQUEST",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def storage_upload_error_handler(request: Request, exc: StorageUploadError) -> JSONResponse:
    """
    Handle StorageUploadError

    Returns 500 Internal Server Error
    """
    logger.error(
        "Storage upload error",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        },
        exc_info=True
    )

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "Failed to upload file to storage. Please try again later.",
            "error_code": "STORAGE_UPLOAD_ERROR",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def storage_download_error_handler(request: Request, exc: StorageDownloadError) -> JSONResponse:
    """
    Handle StorageDownloadError

    Returns 500 Internal Server Error or 404 if file not found
    """
    # Check if it's a "not found" error
    is_not_found = "not found" in str(exc).lower()
    status_code = status.HTTP_404_NOT_FOUND if is_not_found else status.HTTP_500_INTERNAL_SERVER_ERROR

    logger.error(
        "Storage download error",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc),
            "is_not_found": is_not_found
        },
        exc_info=not is_not_found  # Don't log stack trace for 404s
    )

    return JSONResponse(
        status_code=status_code,
        content={
            "detail": str(exc) if is_not_found else "Failed to download file. Please try again later.",
            "error_code": "STORAGE_DOWNLOAD_ERROR",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def storage_delete_error_handler(request: Request, exc: StorageDeleteError) -> JSONResponse:
    """
    Handle StorageDeleteError

    Returns 500 Internal Server Error
    """
    logger.error(
        "Storage delete error",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        },
        exc_info=True
    )

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "Failed to delete file from storage. Please try again later.",
            "error_code": "STORAGE_DELETE_ERROR",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def user_already_exists_handler(request: Request, exc: UserAlreadyExistsError) -> JSONResponse:
    """
    Handle UserAlreadyExistsError

    Returns 409 Conflict
    """
    logger.warning(
        "User already exists",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={
            "detail": str(exc) or "User with this email or Azure AD ID already exists",
            "error_code": "USER_ALREADY_EXISTS",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def invalid_activation_token_handler(request: Request, exc: InvalidActivationTokenError) -> JSONResponse:
    """
    Handle InvalidActivationTokenError

    Returns 400 Bad Request
    """
    logger.warning(
        "Invalid activation token",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": str(exc) or "Invalid activation token",
            "error_code": "INVALID_ACTIVATION_TOKEN",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def activation_token_expired_handler(request: Request, exc: ActivationTokenExpiredError) -> JSONResponse:
    """
    Handle ActivationTokenExpiredError

    Returns 400 Bad Request
    """
    logger.warning(
        "Activation token expired",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": str(exc) or "Activation token has expired. Please request a new activation link.",
            "error_code": "ACTIVATION_TOKEN_EXPIRED",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


async def cannot_delete_self_handler(request: Request, exc: CannotDeleteSelfError) -> JSONResponse:
    """
    Handle CannotDeleteSelfError

    Returns 400 Bad Request
    """
    logger.warning(
        "Cannot delete self",
        extra={
            "path": request.url.path,
            "method": request.method,
            "error": str(exc)
        }
    )

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": str(exc) or "You cannot delete your own account. Another administrator must perform this action.",
            "error_code": "CANNOT_DELETE_SELF",
            "timestamp": datetime.utcnow().isoformat()
        }
    )


def register_exception_handlers(app):
    """
    Register all custom exception handlers with FastAPI app

    Call this in main.py after creating the FastAPI app:

    from app.core.exceptions import register_exception_handlers
    register_exception_handlers(app)

    AI Notes:
        - Handlers convert exceptions to JSON responses
        - All errors logged with request context
        - Consistent error response format
        - HTTP status codes follow REST conventions
    """
    app.add_exception_handler(UserNotFoundError, user_not_found_handler)
    app.add_exception_handler(UserInactiveError, user_inactive_handler)
    app.add_exception_handler(UserLockedError, user_locked_handler)
    app.add_exception_handler(InvalidTokenError, invalid_token_handler)
    app.add_exception_handler(TokenBlacklistedError, token_blacklisted_handler)
    app.add_exception_handler(SSOUnavailableError, sso_unavailable_handler)
    app.add_exception_handler(InsufficientPermissionsError, insufficient_permissions_handler)
    app.add_exception_handler(UserAlreadyExistsError, user_already_exists_handler)
    app.add_exception_handler(InvalidActivationTokenError, invalid_activation_token_handler)
    app.add_exception_handler(ActivationTokenExpiredError, activation_token_expired_handler)
    app.add_exception_handler(CannotDeleteSelfError, cannot_delete_self_handler)
    app.add_exception_handler(NotFoundException, not_found_handler)
    app.add_exception_handler(ForbiddenException, forbidden_handler)
    app.add_exception_handler(BadRequestException, bad_request_handler)
    app.add_exception_handler(StorageUploadError, storage_upload_error_handler)
    app.add_exception_handler(StorageDownloadError, storage_download_error_handler)
    app.add_exception_handler(StorageDeleteError, storage_delete_error_handler)

    logger.info("Custom exception handlers registered")
