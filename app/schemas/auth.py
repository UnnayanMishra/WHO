"""
Authentication Pydantic Schemas

Purpose:
    Pydantic models for authentication request/response validation

    Handles Azure AD SSO login, token refresh, and logout flows.

AI Context:
    All authentication data is validated by these schemas.
    Tokens are returned with proper structure for frontend consumption.

Usage:
    from app.schemas.auth import AzureADLoginRequest, LoginResponse

    @app.post("/auth/sso/azure-ad", response_model=LoginResponse)
    async def login(request: AzureADLoginRequest):
        ...
"""

from pydantic import BaseModel, Field

from app.schemas.user import UserResponse


class AzureADLoginRequest(BaseModel):
    """
    Request schema for Azure AD SSO login

    Frontend sends Azure AD ID token after user authenticates with Microsoft.
    Backend validates this token and returns custom JWT tokens.

    Fields:
    - id_token: Azure AD ID token from Microsoft MSAL
    """
    id_token: str = Field(
        ...,
        min_length=100,
        description="Azure AD ID token from MSAL"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "id_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiIsImtpZCI6..."
            }
        }


class TokenResponse(BaseModel):
    """
    Response schema for token endpoints

    Returns access and refresh tokens.

    Fields:
    - access_token: Short-lived JWT (1 hour)
    - refresh_token: Long-lived JWT (7 days)
    - token_type: Always "bearer"
    """
    access_token: str = Field(
        ...,
        description="JWT access token (1 hour expiry)"
    )
    refresh_token: str = Field(
        ...,
        description="JWT refresh token (7 days expiry)"
    )
    token_type: str = Field(
        default="bearer",
        description="Token type (always bearer)"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "token_type": "bearer"
            }
        }


class LoginResponse(BaseModel):
    """
    Response schema for successful login

    Returns user information and tokens.

    Fields:
    - user: User profile information
    - access_token: Short-lived JWT (1 hour)
    - refresh_token: Long-lived JWT (7 days)
    - token_type: Always "bearer"
    """
    user: UserResponse = Field(
        ...,
        description="User profile information"
    )
    access_token: str = Field(
        ...,
        description="JWT access token"
    )
    refresh_token: str = Field(
        ...,
        description="JWT refresh token"
    )
    token_type: str = Field(
        default="bearer",
        description="Token type"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "user": {
                    "id": "123e4567-e89b-12d3-a456-426614174000",
                    "email": "john.doe@who.int",
                    "first_name": "John",
                    "last_name": "Doe",
                    "role": "rfp_manager",
                    "status": "active",
                    "last_login_at": "2025-01-05T10:30:00Z",
                    "created_at": "2025-01-01T08:00:00Z"
                },
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "token_type": "bearer"
            }
        }


class RefreshTokenRequest(BaseModel):
    """
    Request schema for token refresh

    Client sends refresh token to get new access token.

    Fields:
    - refresh_token: Valid refresh token (not blacklisted, not expired)
    """
    refresh_token: str = Field(
        ...,
        min_length=100,
        description="Refresh token"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
            }
        }


class RefreshTokenResponse(BaseModel):
    """
    Response schema for token refresh

    Returns new access token (refresh token stays the same).

    Fields:
    - access_token: New JWT access token (1 hour expiry)
    - token_type: Always "bearer"
    """
    access_token: str = Field(
        ...,
        description="New JWT access token"
    )
    token_type: str = Field(
        default="bearer",
        description="Token type"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "token_type": "bearer"
            }
        }


class LogoutRequest(BaseModel):
    """
    Request schema for logout

    Client sends both access and refresh tokens to blacklist.

    Fields:
    - access_token: Current access token
    - refresh_token: Current refresh token
    """
    access_token: str = Field(
        ...,
        description="Access token to blacklist"
    )
    refresh_token: str = Field(
        ...,
        description="Refresh token to blacklist"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
            }
        }


class LogoutResponse(BaseModel):
    """
    Response schema for logout

    Confirms successful logout.

    Fields:
    - message: Success message
    """
    message: str = Field(
        default="Successfully logged out",
        description="Success message"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "message": "Successfully logged out"
            }
        }
