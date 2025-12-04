"""
Authentication API Endpoints

Purpose:
    RESTful endpoints for authentication and token management

    Endpoints:
    - POST /auth/sso/azure-ad - Azure AD SSO login
    - POST /auth/refresh - Refresh access token
    - POST /auth/logout - Logout and blacklist tokens
    - GET /auth/me - Get current user profile

AI Context:
    These are the API layer - they call AuthService for business logic.
    All endpoints include comprehensive request/response logging.

    Authentication Flow:
    1. Frontend authenticates with Azure AD (MSAL)
    2. Frontend sends Azure AD token to /auth/sso/azure-ad
    3. Backend validates token, returns custom JWT
    4. Frontend uses JWT for subsequent requests
    5. Frontend refreshes token via /auth/refresh when needed
    6. Frontend logs out via /auth/logout

Usage:
    from app.api.v1.endpoints import auth_router
    app.include_router(auth_router, prefix="/api/v1")
"""

from fastapi import APIRouter, Depends, status, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging
from typing import Optional

from app.db.base import get_db
from app.services import AuthService
from app.core.logging_utils import log_function_call
from app.core.security import create_access_token, create_refresh_token
from app.schemas.auth import (
    AzureADLoginRequest,
    LoginResponse,
    RefreshTokenRequest,
    RefreshTokenResponse,
    LogoutRequest,
    LogoutResponse
)
from app.schemas.user import UserResponse
from app.core.dependencies import get_current_active_user
from app.models.user import User
from app.core.config import settings

logger = logging.getLogger("rfp_tool.api.auth")

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Initialize auth service
auth_service = AuthService()


@log_function_call(level="info", exclude_args=["request", "db"])
@router.post(
    "/sso/azure-ad",
    response_model=LoginResponse,
    status_code=status.HTTP_200_OK,
    summary="Azure AD SSO Login",
    description="""
    Authenticate user via Azure AD Single Sign-On.

    Workflow:
    1. Frontend authenticates user with Azure AD (Microsoft MSAL)
    2. Frontend receives Azure AD ID token
    3. Frontend sends ID token to this endpoint
    4. Backend validates Azure AD token
    5. Backend looks up user in database (pre-registered only)
    6. Backend generates custom JWT tokens
    7. Backend returns user profile + tokens

    Business Rules:
    - User must be pre-registered by admin
    - User status must be ACTIVE
    - User account must not be locked
    - Azure AD object ID linked on first login

    Error Scenarios:
    - 401: Invalid Azure AD token
    - 403: User not registered, inactive, or locked
    - 503: Azure AD service unavailable
    """
)
async def azure_ad_login(
    request: AzureADLoginRequest,
    db: AsyncSession = Depends(get_db)
) -> LoginResponse:
    """
    Authenticate user via Azure AD SSO

    Args:
        request: Azure AD login request (contains id_token)
        db: Database session

    Returns:
        User profile, access token, refresh token

    Raises:
        InvalidTokenError: If Azure AD token invalid (401)
        UserNotFoundError: If user not registered (403)
        UserInactiveError: If user inactive (403)
        UserLockedError: If user locked (403)
        SSOUnavailableError: If Azure AD down (503)
    """
    # Call auth service for SSO workflow (decorator handles function entry logging)
    result = await auth_service.authenticate_azure_ad(
        id_token=request.id_token,
        db=db
    )

    logger.info(
        "Azure AD login successful",
        extra={
            "user_id": str(result["user"].id),
            "email": result["user"].email,
            "role": result["user"].role.value
        }
    )

    return LoginResponse(
        user=UserResponse.model_validate(result["user"]),
        access_token=result["access_token"],
        refresh_token=result["refresh_token"],
        token_type="bearer"
    )


@log_function_call(level="info", exclude_args=["request", "db"])
@router.post(
    "/refresh",
    response_model=RefreshTokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Refresh Access Token",
    description="""
    Generate new access token using refresh token.

    Workflow:
    1. Client sends refresh token
    2. Backend validates refresh token
    3. Backend checks token not blacklisted
    4. Backend verifies user still active
    5. Backend generates new access token
    6. Backend returns new access token (refresh token unchanged)

    Business Rules:
    - Refresh token must be valid and not expired
    - Refresh token must not be blacklisted
    - User must still exist and be active
    - New access token has fresh 1-hour expiry

    Error Scenarios:
    - 401: Invalid or blacklisted refresh token
    - 403: User not found or inactive
    """
)
async def refresh_token(
    request: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db)
) -> RefreshTokenResponse:
    """
    Refresh access token

    Args:
        request: Refresh token request
        db: Database session

    Returns:
        New access token

    Raises:
        InvalidTokenError: If refresh token invalid (401)
        TokenBlacklistedError: If token blacklisted (401)
        UserNotFoundError: If user not found (403)
        UserInactiveError: If user inactive (403)
    """
    # Call auth service for token refresh (decorator handles function entry logging)
    new_access_token = await auth_service.refresh_access_token(
        refresh_token=request.refresh_token,
        db=db
    )

    logger.info("Access token refreshed successfully")

    return RefreshTokenResponse(
        access_token=new_access_token,
        token_type="bearer"
    )


@log_function_call(level="info", exclude_args=["request", "db"])
@router.post(
    "/logout",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Logout",
    description="""
    Logout user by blacklisting tokens.

    Workflow:
    1. Client sends both access and refresh tokens
    2. Backend decodes tokens to extract JTIs
    3. Backend adds both tokens to blacklist
    4. Backend returns success
    5. Client clears local token storage

    Business Rules:
    - Both access and refresh tokens are blacklisted
    - Tokens remain blacklisted until natural expiration
    - Blacklist entries cleaned up by background job
    - Cannot reuse blacklisted tokens

    Error Scenarios:
    - 401: Invalid tokens (cannot decode)
    """
)
async def logout(
    request: LogoutRequest,
    db: AsyncSession = Depends(get_db)
) -> LogoutResponse:
    """
    Logout user

    Args:
        request: Logout request (contains both tokens)
        db: Database session

    Returns:
        Success message

    Raises:
        InvalidTokenError: If tokens cannot be decoded (401)
    """
    # Call auth service for logout (decorator handles function entry logging)
    await auth_service.logout(
        access_token=request.access_token,
        refresh_token=request.refresh_token,
        db=db
    )

    logger.info("User logged out successfully")

    return LogoutResponse(message="Successfully logged out")


@log_function_call(level="debug", exclude_args=["current_user"])
@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Current User",
    description="""
    Get current authenticated user's profile.

    Workflow:
    1. Client sends request with Authorization header
    2. Backend validates JWT token (via dependency)
    3. Backend returns user profile

    Business Rules:
    - Requires valid access token
    - User must be active
    - Token must not be blacklisted

    Error Scenarios:
    - 401: Invalid or expired token
    - 403: User inactive
    """
)
async def get_current_user_profile(
    current_user: User = Depends(get_current_active_user)
) -> UserResponse:
    """
    Get current user profile

    Args:
        current_user: Current authenticated user (from dependency)

    Returns:
        User profile

    AI Notes:
        - No database query needed (user from dependency)
        - Dependency already validated token and user status
        - Simple pass-through endpoint
    """
    # Decorator handles function entry logging
    return UserResponse.model_validate(current_user)


@log_function_call(level="info", exclude_args=["x_api_key", "db"])
@router.post(
    "/test/token",
    response_model=LoginResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Test Token (LOCAL ONLY)",
    description="""
    Generate JWT tokens for testing purposes.

    **WARNING: This endpoint is ONLY available in local development environment.**

    Purpose:
    - Bypass Azure AD SSO for API testing
    - Generate valid JWT tokens directly
    - Test RBAC and authentication flows

    Workflow:
    1. Send POST with user_id in body and X-API-Key header
    2. Backend validates API key matches TEST_API_KEY
    3. Backend checks ENVIRONMENT == "local"
    4. Backend looks up user in database
    5. Backend generates access + refresh tokens
    6. Backend returns tokens + user profile

    Business Rules:
    - Only works when ENVIRONMENT=local
    - Requires valid TEST_API_KEY in header
    - User must exist in database
    - User must be active

    Error Scenarios:
    - 404: Endpoint not found (production environment)
    - 401: Invalid or missing API key
    - 404: User not found
    - 403: User inactive

    Request Headers:
    - X-API-Key: Test API key from config

    Request Body:
    ```json
    {
      "user_id": "00000000-0000-0000-0000-000000000001"
    }
    ```
    """
)
async def get_test_token(
    user_id: Optional[str] = None,
    email: Optional[str] = None,
    x_api_key: Optional[str] = Header(None, alias="X-API-Key"),
    db: AsyncSession = Depends(get_db)
):
    """
    Generate test tokens for local development

    Args:
        user_id: UUID of user to generate token for (optional if email provided)
        email: Email of user to generate token for (optional if user_id provided)
        db: Database session
        x_api_key: API key from header

    Returns:
        LoginResponse with access token, refresh token, and user profile

    Raises:
        HTTPException 404: If not in local environment
        HTTPException 401: If API key invalid
        HTTPException 404: If user not found
        HTTPException 403: If user inactive

    AI Notes:
        - This endpoint MUST be disabled in production
        - Environment check happens first
        - API key validation is required
        - Uses same token creation functions as SSO
    """
    # SECURITY: Only allow in local and development environments
    if settings.ENVIRONMENT not in ["local", "development"]:
        logger.warning(
            "Test token endpoint accessed in non-local/non-development environment",
            extra={"environment": settings.ENVIRONMENT}
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Endpoint not found"
        )

    # Validate API key
    if not x_api_key or x_api_key != settings.TEST_API_KEY:
        logger.warning(
            "Invalid API key for test token endpoint",
            extra={"provided_key": x_api_key[:10] + "..." if x_api_key else None}
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key"
        )

    # Validate that at least one identifier is provided
    if not user_id and not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either user_id or email must be provided"
        )

    # Look up user in database by user_id or email
    if user_id:
        result = await db.execute(
            select(User).where(User.id == user_id)
        )
    else:
        result = await db.execute(
            select(User).where(User.email == email)
        )
    user = result.scalar_one_or_none()

    if not user:
        logger.warning(
            "Test token requested for non-existent user",
            extra={"user_id": user_id, "email": email}
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Check user is active
    if user.status != "active":
        logger.warning(
            "Test token requested for inactive user",
            extra={"user_id": user_id, "status": user.status}
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )

    # Generate tokens using same functions as SSO
    access_token = create_access_token(
        user_id=str(user.id),
        email=user.email,
        role=user.role.value
    )

    refresh_token = create_refresh_token(
        user_id=str(user.id),
        email=user.email
    )

    logger.info(
        "Test tokens generated successfully",
        extra={
            "user_id": str(user.id),
            "email": user.email,
            "role": user.role.value
        }
    )

    # Return same response format as SSO login
    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )
