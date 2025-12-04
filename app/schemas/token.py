"""
Token Pydantic Schemas

Purpose:
    Pydantic models for JWT token payload validation

    Defines the structure of JWT claims for access and refresh tokens.

AI Context:
    These schemas validate token payloads after JWT decode.
    Ensures tokens have all required claims before processing.

Usage:
    from app.schemas.token import TokenPayload

    payload = decode_token(token)
    token_data = TokenPayload(**payload)
"""

from pydantic import BaseModel, UUID4, Field
from datetime import datetime
from typing import Optional


class TokenPayload(BaseModel):
    """
    JWT token payload schema

    Validates decoded JWT token claims.

    Fields:
    - sub: Subject (user_id)
    - email: User email
    - role: User role
    - exp: Expiration timestamp
    - iat: Issued at timestamp
    - jti: JWT ID (for blacklist)
    - type: Token type (access or refresh)

    Note:
    - Access tokens have: sub, email, role, exp, iat, jti
    - Refresh tokens have: sub, email, exp, iat, jti, type="refresh"
    """
    sub: UUID4 = Field(
        ...,
        description="Subject (user ID)"
    )
    email: str = Field(
        ...,
        description="User email"
    )
    role: Optional[str] = Field(
        default=None,
        description="User role (only in access tokens)"
    )
    exp: int = Field(
        ...,
        description="Expiration timestamp (Unix)"
    )
    iat: int = Field(
        ...,
        description="Issued at timestamp (Unix)"
    )
    jti: str = Field(
        ...,
        description="JWT ID (for blacklist)"
    )
    type: Optional[str] = Field(
        default=None,
        description="Token type (only in refresh tokens)"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "sub": "123e4567-e89b-12d3-a456-426614174000",
                "email": "john.doe@who.int",
                "role": "rfp_manager",
                "exp": 1704451200,
                "iat": 1704447600,
                "jti": "a1b2c3d4-e5f6-7g8h-9i0j-k1l2m3n4o5p6"
            }
        }


class AccessTokenPayload(TokenPayload):
    """
    Access token payload schema

    Access tokens MUST have role field.
    """
    role: str = Field(
        ...,
        description="User role (required for access tokens)"
    )


class RefreshTokenPayload(TokenPayload):
    """
    Refresh token payload schema

    Refresh tokens MUST have type="refresh" field.
    """
    type: str = Field(
        default="refresh",
        description="Token type (must be 'refresh')"
    )
    role: Optional[str] = Field(
        default=None,
        description="User role (not included in refresh tokens)"
    )
