"""
Token Blacklist Model

Purpose:
    Database-based token blacklist for logout functionality

    Replaces Redis: Stores blacklisted JWTs in database instead of Redis cache.
    When user logs out, their tokens are added to this table.

AI Context:
    We store only the JWT ID (jti claim) instead of the full token for efficiency.
    Expired tokens are cleaned up daily by a background job.

Usage:
    from app.models.token_blacklist import TokenBlacklist, TokenType

    # Check if token is blacklisted
    result = await db.execute(
        select(TokenBlacklist).where(TokenBlacklist.token_jti == jti)
    )
    is_blacklisted = result.scalar_one_or_none() is not None
"""

from sqlalchemy import Column, String, DateTime, Enum as SQLEnum, ForeignKey, Index
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from datetime import datetime
import uuid
import enum

from app.db.base import Base


class TokenType(str, enum.Enum):
    """
    Token type enum

    ACCESS: Short-lived access token (1 hour)
    REFRESH: Long-lived refresh token (7 days)
    """
    ACCESS = "access"
    REFRESH = "refresh"


class TokenBlacklist(Base):
    """
    Token blacklist for logout functionality

    When a user logs out, both access and refresh tokens are added to this table.
    All subsequent requests with these tokens will be rejected.

    Fields:
    - id: Unique identifier
    - token_jti: JWT ID from token claims (unique, indexed)
    - user_id: User who owns the token (FK to users)
    - token_type: Type of token (access or refresh)
    - blacklisted_at: When token was blacklisted
    - expires_at: When token expires (for cleanup)

    Indexes:
    - token_jti (unique, for fast lookup)
    - expires_at (for cleanup job)
    - user_id (for user-specific queries)

    Cleanup:
    - Daily job deletes tokens where expires_at < now()
    - Prevents table from growing indefinitely
    """

    __tablename__ = "token_blacklist"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique identifier"
    )

    # Token information
    token_jti = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
        comment="JWT ID from token claims (jti)"
    )

    # User reference
    user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id"),
        nullable=False,
        index=True,
        comment="User who owns this token"
    )

    # Token metadata
    token_type = Column(
        SQLEnum(TokenType),
        nullable=False,
        comment="Token type (access or refresh)"
    )

    # Timestamps
    blacklisted_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="When token was blacklisted"
    )

    expires_at = Column(
        DateTime,
        nullable=False,
        index=True,  # Index for cleanup job
        comment="When token expires (for cleanup)"
    )

    # Composite index for fast lookups
    __table_args__ = (
        Index('idx_token_jti_expires', 'token_jti', 'expires_at'),
        Index('idx_user_token_type', 'user_id', 'token_type'),
    )

    def __repr__(self):
        return f"<TokenBlacklist(jti={self.token_jti[:10]}..., type={self.token_type}, expires={self.expires_at})>"
