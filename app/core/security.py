"""
Security Utilities for JWT Token Management

Purpose:
    JWT token generation, validation, and decoding

    Handles:
    - Access token creation (1 hour expiry)
    - Refresh token creation (7 days expiry)
    - Token validation and decoding
    - Logging for AI-assisted debugging

AI Context:
    All tokens include JTI (JWT ID) for blacklist functionality.
    Tokens are signed with HS256 algorithm using secret key.

Usage:
    from app.core.security import create_access_token, decode_token

    token = create_access_token(user_id, email, role)
    payload = decode_token(token)
"""

from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from jose import jwt, JWTError
from uuid import uuid4
import logging

from app.core.config import settings
from app.core.logging_utils import log_function_call

logger = logging.getLogger("rfp_tool.security")


@log_function_call(level="debug", log_result=False)
def create_access_token(
    user_id: str,
    email: str,
    role: str,
    expires_delta: Optional[timedelta] = None
) -> str:
    """
    Create JWT access token

    Access tokens are short-lived (1 hour) and include user role for RBAC.

    Args:
        user_id: User UUID
        email: User email
        role: User role (admin or rfp_manager)
        expires_delta: Optional custom expiry duration

    Returns:
        Encoded JWT access token

    Token Structure:
        {
            "sub": user_id,
            "email": email,
            "role": role,
            "exp": expiration_timestamp,
            "iat": issued_at_timestamp,
            "jti": jwt_id (for blacklist)
        }
    """
    now = datetime.utcnow()
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))

    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "exp": expire,
        "iat": now,
        "jti": str(uuid4())  # Unique token ID for blacklist
    }

    token = jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )

    # Log token details only in local (decorator handles function entry/exit)
    if settings.ENVIRONMENT == "local":
        logger.debug(
            "Token details",
            extra={
                "user_id": user_id,
                "email": email,
                "role": role,
                "expires_at": expire.isoformat(),
                "jti": payload["jti"]
            }
        )

    return token


@log_function_call(level="debug", log_result=False)
def create_refresh_token(user_id: str, email: str) -> str:
    """
    Create JWT refresh token

    Refresh tokens are long-lived (7 days) and can be used to get new access tokens.
    They do NOT include role information.

    Args:
        user_id: User UUID
        email: User email

    Returns:
        Encoded JWT refresh token

    Token Structure:
        {
            "sub": user_id,
            "email": email,
            "exp": expiration_timestamp,
            "iat": issued_at_timestamp,
            "jti": jwt_id (for blacklist),
            "type": "refresh"
        }
    """
    now = datetime.utcnow()
    expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

    payload = {
        "sub": str(user_id),
        "email": email,
        "exp": expire,
        "iat": now,
        "jti": str(uuid4()),
        "type": "refresh"  # Explicitly mark as refresh token
    }

    token = jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )

    # Log token details only in local (decorator handles function entry/exit)
    if settings.ENVIRONMENT == "local":
        logger.debug(
            "Token details",
            extra={
                "user_id": user_id,
                "email": email,
                "expires_at": expire.isoformat(),
                "jti": payload["jti"]
            }
        )

    return token


@log_function_call(level="debug", exclude_args=["token"])
def decode_token(token: str) -> Dict[str, Any]:
    """
    Decode and validate JWT token

    Validates:
    - Token signature
    - Token expiration
    - Token structure

    Args:
        token: JWT token string

    Returns:
        Decoded token payload as dictionary

    Raises:
        ValueError: If token is invalid, expired, or malformed

    Token Payload:
        {
            "sub": user_id,
            "email": email,
            "role": role (access tokens only),
            "exp": expiration_timestamp,
            "iat": issued_at_timestamp,
            "jti": jwt_id,
            "type": "refresh" (refresh tokens only)
        }
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM]
        )

        # Log decoded token details (decorator handles function entry/exit)
        if settings.ENVIRONMENT == "local":
            logger.debug(
                "Token decoded successfully",
                extra={
                    "user_id": payload.get("sub"),
                    "email": payload.get("email"),
                    "jti": payload.get("jti"),
                    "type": payload.get("type", "access")
                }
            )

        return payload

    except JWTError as e:
        logger.warning(
            "Token decode failed",
            extra={
                "error": str(e),
                "error_type": type(e).__name__,
                "token_prefix": token[:20] + "..." if len(token) > 20 else token
            }
        )
        raise ValueError(f"Invalid token: {str(e)}")


def verify_token_not_expired(payload: Dict[str, Any]) -> bool:
    """
    Verify token is not expired

    Args:
        payload: Decoded token payload

    Returns:
        True if token is valid, False if expired
    """
    try:
        exp_timestamp = payload.get("exp")
        if not exp_timestamp:
            return False

        exp_datetime = datetime.fromtimestamp(exp_timestamp)
        is_valid = exp_datetime > datetime.utcnow()

        if not is_valid:
            logger.warning(
                "Token is expired",
                extra={
                    "exp": exp_datetime.isoformat(),
                    "now": datetime.utcnow().isoformat(),
                    "user_id": payload.get("sub")
                }
            )

        return is_valid

    except Exception as e:
        logger.error(
            "Error verifying token expiration",
            extra={"error": str(e)},
            exc_info=True
        )
        return False
