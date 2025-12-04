"""
Authentication Service - Business Logic for SSO and Token Management

Purpose:
    Orchestrates Azure AD SSO authentication workflow

    Handles:
    - Azure AD token validation (via AzureADValidator)
    - User lookup and provisioning checks
    - Custom JWT token generation
    - Token refresh and blacklist management
    - Failed login tracking and account locking

Dependencies:
    - app.integrations.sso: Azure AD validation
    - app.db.repositories: User database operations
    - app.core.security: JWT token generation
    - app.models: User and TokenBlacklist models

AI Context:
    This is the CORE authentication business logic.
    API endpoints call these service methods, which orchestrate:
    1. External SSO validation
    2. Database lookups
    3. Business rules (is user active? locked?)
    4. Token generation
    5. Logging and error handling

    All operations include comprehensive logging for AI-assisted debugging.

Key Business Rules:
    - Pre-registered users only (403 if not in database)
    - Active users only (403 if status=inactive)
    - Account locking after 5 failed attempts (30 min lockout)
    - Token blacklist on logout (no reuse of old tokens)
    - 1-hour access tokens, 7-day refresh tokens
    - Azure AD object ID linked on first successful login

Usage:
    from app.services import AuthService

    auth_service = AuthService()

    # Authenticate with Azure AD
    result = await auth_service.authenticate_azure_ad(id_token, db)
    # Returns: {"user": User, "access_token": str, "refresh_token": str}

    # Refresh access token
    new_access_token = await auth_service.refresh_access_token(refresh_token, db)

    # Logout
    await auth_service.logout(access_token, refresh_token, db)
"""

from typing import Dict, Any
from datetime import datetime, timedelta
from uuid import UUID
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text, select, func

from app.integrations.sso import (
    azure_ad_validator,
    SSOValidationError,
    SSOServiceUnavailableError
)
from app.db.repositories import execute_user_operation
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token
)
from app.models.user import User, UserStatus
from app.models.token_blacklist import TokenBlacklist, TokenType
from app.core.config import settings

logger = logging.getLogger("rfp_tool.service.auth")


class AuthService:
    """
    Authentication service for SSO and token management

    Responsibilities:
        - Azure AD SSO authentication workflow
        - User authorization checks (active, not locked)
        - JWT token lifecycle (create, refresh, blacklist)
        - Failed login tracking and account locking
        - Comprehensive logging for all auth events

    Usage:
        service = AuthService()
        result = await service.authenticate_azure_ad(id_token, db)

    AI Notes:
        - All methods are async (database operations)
        - Comprehensive logging in local/dev environments
        - Business logic separated from API layer
        - Error messages safe for client (no sensitive info)
    """

    async def authenticate_azure_ad(
        self,
        id_token: str,
        db: AsyncSession
    ) -> Dict[str, Any]:
        """
        Authenticate user via Azure AD SSO

        Complete SSO Workflow:
        1. Validate Azure AD ID token (signature, claims, expiration)
        2. Extract user info (email, name, object_id, roles)
        3. Lookup user in database by email
        4. Check user status (active, not locked, not suspended)
        5. Link Azure AD object ID if first login
        6. Update last login timestamp
        7. Reset failed login counter
        8. Generate custom JWT tokens (access + refresh)
        9. Return user profile and tokens

        Args:
            id_token: Azure AD ID token from frontend MSAL
            db: SQLAlchemy async session

        Returns:
            Dictionary with structure:
            {
                "user": User,  # User model instance
                "access_token": str,  # 1-hour JWT
                "refresh_token": str  # 7-day JWT
            }

        Raises:
            SSOValidationError: If Azure AD token invalid
            SSOServiceUnavailableError: If Azure AD unreachable
            ValueError: If user not found, inactive, or locked

        AI Notes:
            - This is the MAIN SSO entry point
            - Called by POST /api/v1/auth/sso/azure-ad endpoint
            - Pre-registered users only (no auto-provisioning)
            - Comprehensive logging at each step
            - Business rules enforced (active, not locked)

        Business Rules:
            - User must exist in database (pre-registered by admin)
            - User status must be ACTIVE
            - User account must not be locked
            - Azure AD object ID linked on first successful login
            - Failed login counter reset on successful login

        Error Scenarios:
            - User not found: 403 USER_NOT_REGISTERED
            - User inactive: 403 USER_INACTIVE
            - User locked: 403 ACCOUNT_LOCKED (with unlock time)
            - Invalid token: 401 INVALID_TOKEN
            - Azure AD down: 503 SERVICE_UNAVAILABLE
        """
        try:
            logger.info(
                "Starting Azure AD authentication",
                extra={"token_length": len(id_token)}
            )

            # Step 1: Validate Azure AD token
            # Why: Ensure token is genuine and extract user info
            try:
                user_info = await azure_ad_validator.validate_token(id_token)

                if settings.ENVIRONMENT == "local":
                    logger.debug(
                        "Azure AD token validated",
                        extra={
                            "email": user_info.get("email"),
                            "azure_ad_object_id": user_info.get("azure_ad_object_id")
                        }
                    )

            except SSOValidationError as e:
                logger.warning(
                    "Azure AD token validation failed",
                    extra={"error": str(e)}
                )
                raise ValueError(f"Invalid Azure AD token: {str(e)}")

            except SSOServiceUnavailableError as e:
                logger.error(
                    "Azure AD service unavailable",
                    extra={"error": str(e)}
                )
                raise

            # Step 2: Lookup user by email
            # Why: Check if user is pre-registered
            email = user_info.get("email")
            user = await execute_user_operation(
                db=db,
                operation="get_by_email",
                email=email
            )

            if not user:
                logger.warning(
                    "User not found in database",
                    extra={
                        "email": email,
                        "azure_ad_object_id": user_info.get("azure_ad_object_id")
                    }
                )
                raise ValueError(
                    "User not registered. Please contact your administrator to create an account."
                )

            # Step 3: Check user status
            # Why: Enforce business rules (active, not locked)

            # Check if account is locked
            if user.is_locked:
                now = datetime.utcnow()
                if user.locked_until and user.locked_until > now:
                    # Still locked
                    remaining_minutes = int((user.locked_until - now).total_seconds() / 60)
                    logger.warning(
                        "Login attempt for locked account",
                        extra={
                            "user_id": str(user.id),
                            "email": email,
                            "locked_until": user.locked_until.isoformat(),
                            "remaining_minutes": remaining_minutes
                        }
                    )
                    raise ValueError(
                        f"Account is locked due to too many failed login attempts. "
                        f"Try again in {remaining_minutes} minutes."
                    )
                else:
                    # Lock expired, unlock user
                    logger.info(
                        "Auto-unlocking expired account lock",
                        extra={"user_id": str(user.id), "email": email}
                    )
                    user = await execute_user_operation(
                        db=db,
                        operation="unlock_user",
                        user_id=user.id
                    )

            # Check if user is active
            if user.status != UserStatus.ACTIVE:
                logger.warning(
                    "Login attempt for inactive user",
                    extra={
                        "user_id": str(user.id),
                        "email": email,
                        "status": user.status.value
                    }
                )
                raise ValueError(
                    "Your account is inactive. Please contact your administrator."
                )

            # Step 4: Link Azure AD object ID if first login
            # Why: Enable lookup by Azure AD object ID in future
            azure_ad_object_id = user_info.get("azure_ad_object_id")
            if not user.azure_ad_object_id and azure_ad_object_id:
                logger.info(
                    "Linking Azure AD object ID to user (first SSO login)",
                    extra={
                        "user_id": str(user.id),
                        "email": email,
                        "azure_ad_object_id": azure_ad_object_id
                    }
                )
                user = await execute_user_operation(
                    db=db,
                    operation="update_azure_id",
                    user_id=user.id,
                    azure_ad_object_id=azure_ad_object_id
                )

            # Step 5: Update last login timestamp
            # Why: Track user activity
            user = await execute_user_operation(
                db=db,
                operation="update_last_login",
                user_id=user.id,
                login_time=datetime.utcnow()
            )

            # Step 6: Reset failed login counter
            # Why: Successful login resets counter
            if user.failed_login_attempts > 0:
                user = await execute_user_operation(
                    db=db,
                    operation="reset_failed_login",
                    user_id=user.id
                )

            # Step 7: Generate custom JWT tokens
            # Why: Frontend uses OUR tokens, not Azure AD tokens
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
                "Azure AD authentication successful",
                extra={
                    "user_id": str(user.id),
                    "email": email,
                    "role": user.role.value,
                    "first_sso_login": user.azure_ad_object_id == azure_ad_object_id
                }
            )

            return {
                "user": user,
                "access_token": access_token,
                "refresh_token": refresh_token
            }

        except ValueError:
            # Re-raise ValueError (business rule violations)
            raise

        except SSOServiceUnavailableError:
            # Re-raise SSO service errors
            raise

        except Exception as e:
            logger.error(
                "Unexpected error during Azure AD authentication",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise ValueError(f"Authentication failed: {str(e)}")

    async def refresh_access_token(
        self,
        refresh_token: str,
        db: AsyncSession
    ) -> str:
        """
        Generate new access token using refresh token

        Workflow:
        1. Decode and validate refresh token
        2. Check if refresh token is blacklisted
        3. Lookup user by ID from token
        4. Verify user is still active
        5. Generate new access token
        6. Return new access token

        Args:
            refresh_token: Current refresh token (7-day JWT)
            db: SQLAlchemy async session

        Returns:
            New access token (1-hour JWT)

        Raises:
            ValueError: If token invalid, blacklisted, or user inactive

        AI Notes:
            - Refresh token itself is NOT rotated (remains valid)
            - Only access token is regenerated
            - Check blacklist before generating new token
            - Verify user is still active (status may have changed)

        Business Rules:
            - Refresh token must be valid and not expired
            - Refresh token must not be blacklisted
            - User must still exist and be active
            - New access token has fresh 1-hour expiry

        Error Scenarios:
            - Invalid token: 401 INVALID_TOKEN
            - Blacklisted token: 401 TOKEN_BLACKLISTED
            - User not found: 403 USER_NOT_FOUND
            - User inactive: 403 USER_INACTIVE
        """
        try:
            logger.info("Refreshing access token")

            # Step 1: Decode refresh token
            try:
                payload = decode_token(refresh_token)

                # Verify it's a refresh token
                if payload.get("type") != "refresh":
                    logger.warning(
                        "Attempted to refresh with access token",
                        extra={"token_type": payload.get("type")}
                    )
                    raise ValueError("Invalid token type. Must be refresh token.")

                if settings.ENVIRONMENT == "local":
                    logger.debug(
                        "Refresh token decoded",
                        extra={
                            "user_id": payload.get("sub"),
                            "jti": payload.get("jti")
                        }
                    )

            except ValueError as e:
                logger.warning(
                    "Refresh token decode failed",
                    extra={"error": str(e)}
                )
                raise ValueError(f"Invalid refresh token: {str(e)}")

            # Step 2: Check if token is blacklisted
            token_jti = payload.get("jti")
            blacklisted = await db.execute(
                select(TokenBlacklist).where(
                    TokenBlacklist.token_jti == token_jti,
                    TokenBlacklist.expires_at > func.current_timestamp()
                )
            )
            if blacklisted.scalar_one_or_none() is not None:
                logger.warning(
                    "Attempted refresh with blacklisted token",
                    extra={"jti": token_jti, "user_id": payload.get("sub")}
                )
                raise ValueError("Token has been revoked. Please login again.")

            # Step 3: Lookup user
            user_id = payload.get("sub")
            user = await execute_user_operation(
                db=db,
                operation="get_by_id",
                user_id=UUID(user_id)
            )

            if not user:
                logger.warning(
                    "Refresh token for non-existent user",
                    extra={"user_id": user_id}
                )
                raise ValueError("User not found. Please login again.")

            # Step 4: Verify user is active
            if user.status != UserStatus.ACTIVE:
                logger.warning(
                    "Refresh attempt for inactive user",
                    extra={"user_id": str(user.id), "status": user.status.value}
                )
                raise ValueError("Your account is inactive. Please contact your administrator.")

            # Step 5: Generate new access token
            new_access_token = create_access_token(
                user_id=str(user.id),
                email=user.email,
                role=user.role.value
            )

            logger.info(
                "Access token refreshed successfully",
                extra={
                    "user_id": str(user.id),
                    "email": user.email
                }
            )

            return new_access_token

        except ValueError:
            # Re-raise ValueError
            raise

        except Exception as e:
            logger.error(
                "Unexpected error during token refresh",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise ValueError(f"Token refresh failed: {str(e)}")

    async def logout(
        self,
        access_token: str,
        refresh_token: str,
        db: AsyncSession
    ) -> bool:
        """
        Logout user by blacklisting tokens

        Workflow:
        1. Decode both tokens to extract JTIs and expiration times
        2. Add both tokens to blacklist table
        3. Return success

        Args:
            access_token: Current access token
            refresh_token: Current refresh token
            db: SQLAlchemy async session

        Returns:
            True if successful

        Raises:
            ValueError: If tokens cannot be decoded

        AI Notes:
            - Both access and refresh tokens are blacklisted
            - Tokens remain blacklisted until their expiration time
            - Cleanup job removes expired blacklist entries
            - Stores JTI (not full token) for security

        Business Rules:
            - Both tokens must be valid (decodable)
            - JTI extracted from token payload
            - Expiration time stored for cleanup
            - User ID linked for audit trail

        Token Blacklist Table:
            Columns: token_jti, user_id, token_type, blacklisted_at, expires_at
            Cleanup: Background job removes expired entries daily
        """
        try:
            logger.info("Processing logout request")

            # Decode access token
            try:
                access_payload = decode_token(access_token)
                access_jti = access_payload.get("jti")
                access_exp = datetime.fromtimestamp(access_payload.get("exp"))
                user_id = access_payload.get("sub")

                if settings.ENVIRONMENT == "local":
                    logger.debug(
                        "Access token decoded for logout",
                        extra={"jti": access_jti, "user_id": user_id}
                    )

            except ValueError as e:
                logger.warning(
                    "Invalid access token during logout",
                    extra={"error": str(e)}
                )
                raise ValueError(f"Invalid access token: {str(e)}")

            # Decode refresh token
            try:
                refresh_payload = decode_token(refresh_token)
                refresh_jti = refresh_payload.get("jti")
                refresh_exp = datetime.fromtimestamp(refresh_payload.get("exp"))

                if settings.ENVIRONMENT == "local":
                    logger.debug(
                        "Refresh token decoded for logout",
                        extra={"jti": refresh_jti}
                    )

            except ValueError as e:
                logger.warning(
                    "Invalid refresh token during logout",
                    extra={"error": str(e)}
                )
                raise ValueError(f"Invalid refresh token: {str(e)}")

            # Add access token to blacklist
            access_blacklist = TokenBlacklist(
                token_jti=access_jti,
                user_id=UUID(user_id),
                token_type=TokenType.ACCESS,
                expires_at=access_exp
            )
            db.add(access_blacklist)

            # Add refresh token to blacklist
            refresh_blacklist = TokenBlacklist(
                token_jti=refresh_jti,
                user_id=UUID(user_id),
                token_type=TokenType.REFRESH,
                expires_at=refresh_exp
            )
            db.add(refresh_blacklist)

            await db.commit()

            logger.info(
                "User logged out successfully",
                extra={
                    "user_id": user_id,
                    "access_jti": access_jti,
                    "refresh_jti": refresh_jti
                }
            )

            return True

        except ValueError:
            # Re-raise ValueError
            raise

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error during logout",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise ValueError(f"Logout failed: {str(e)}")
