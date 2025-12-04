"""
User Model for RFP Generation Tool

Purpose:
    SQLAlchemy model for users with Azure AD SSO integration

    Supports:
    - Azure AD SSO authentication
    - Role-based access control (Admin, RFP Manager)
    - Account locking for failed login attempts
    - Active/Inactive status

AI Context:
    Users must be pre-registered by admins before they can login.
    Azure AD SSO validates the user, but we check if they exist in our database.

Usage:
    from app.models.user import User, UserRole, UserStatus

    user = await db.execute(select(User).where(User.email == email))
"""

from sqlalchemy import Column, String, Boolean, DateTime, Integer, Enum as SQLEnum, ForeignKey
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.db.base import Base


class UserRole(str, enum.Enum):
    """
    User roles for RBAC (Role-Based Access Control)

    ADMIN: Full access to all features including user management
    RFP_MANAGER: Can create, edit, and manage RFPs
    PANEL_MEMBER: Can evaluate RFPs but cannot create or manage projects
    """
    ADMIN = "ADMIN"
    RFP_MANAGER = "RFP_MANAGER"
    PANEL_MEMBER = "PANEL_MEMBER"


class UserStatus(str, enum.Enum):
    """
    User account status

    ACTIVE: User can login and access the system
    INACTIVE: User cannot login (soft delete)
    """
    ACTIVE = "active"
    INACTIVE = "inactive"


class User(Base):
    """
    User model with Azure AD SSO integration

    Fields:
    - id: Unique user identifier (UUID)
    - email: User email (unique, from Azure AD)
    - first_name, last_name: User name (from Azure AD)
    - azure_ad_object_id: Azure AD object ID (unique, for SSO mapping)
    - role: User role (admin, rfp_manager, or panel_member)
    - status: Account status (active or inactive)
    - failed_login_attempts: Counter for failed logins
    - is_locked: Account lock status
    - locked_until: Timestamp when lock expires
    - last_login_at: Last successful login timestamp
    - created_at, updated_at: Audit timestamps
    - created_by, updated_by: Audit trail - track who created/modified records
    - deleted_at: Soft delete timestamp (NULL = not deleted)
    - activation_token: Secure token for email activation
    - activation_token_expires: Token expiration timestamp
    - is_email_verified: Email verification status

    Indexes:
    - email (unique)
    - azure_ad_object_id (unique)
    - activation_token (unique)
    - created_by, updated_by, deleted_at (for queries)

    Security:
    - Accounts are locked for 30 minutes after 5 failed login attempts
    - Only active users can login (status = active)
    - Pre-registration required (users must exist in DB before login)
    - Email verification required for account activation
    """

    __tablename__ = "users"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique user identifier"
    )

    # User information
    email = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
        comment="User email address from Azure AD"
    )
    first_name = Column(
        String(100),
        nullable=False,
        comment="User first name from Azure AD"
    )
    last_name = Column(
        String(100),
        nullable=False,
        comment="User last name from Azure AD"
    )

    # Azure AD integration
    azure_ad_object_id = Column(
        String(255),
        unique=True,
        nullable=True,
        index=True,
        comment="Azure AD object ID for SSO mapping"
    )

    # Role and status
    role = Column(
        SQLEnum(UserRole),
        nullable=False,
        default=UserRole.RFP_MANAGER,
        comment="User role for RBAC"
    )
    status = Column(
        SQLEnum(UserStatus),
        nullable=False,
        default=UserStatus.INACTIVE,
        comment="Account status (active/inactive)"
    )

    # Security fields
    failed_login_attempts = Column(
        Integer,
        default=0,
        nullable=False,
        comment="Counter for failed login attempts"
    )
    is_locked = Column(
        Boolean,
        default=False,
        nullable=False,
        comment="Account lock status"
    )
    locked_until = Column(
        DateTime,
        nullable=True,
        comment="Timestamp when account lock expires"
    )

    # Timestamps
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="Record creation timestamp"
    )
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        comment="Record last update timestamp"
    )
    last_login_at = Column(
        DateTime,
        nullable=True,
        comment="Last successful login timestamp"
    )

    # Audit fields - Track who created/updated records
    # Note: Using NO ACTION instead of SET NULL to avoid SQL Server cascade cycles
    created_by = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=True,
        index=True,
        comment="User who created this record"
    )
    updated_by = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=True,
        index=True,
        comment="User who last updated this record"
    )

    # Soft delete
    deleted_at = Column(
        DateTime,
        nullable=True,
        index=True,
        comment="Timestamp when user was soft-deleted (NULL = not deleted)"
    )

    # Email verification fields
    activation_token = Column(
        String(255),
        nullable=True,
        unique=True,
        index=True,
        comment="Secure token for email activation link"
    )
    activation_token_expires = Column(
        DateTime,
        nullable=True,
        comment="Expiration timestamp for activation token"
    )
    is_email_verified = Column(
        Boolean,
        default=False,
        nullable=False,
        comment="Whether user has verified their email address"
    )

    # Relationships
    created_projects = relationship(
        "Project",
        foreign_keys="Project.created_by_user_id",
        back_populates="created_by"
    )
    project_memberships = relationship(
        "ProjectMember",
        foreign_keys="ProjectMember.user_id",
        back_populates="user"
    )
    uploaded_documents = relationship(
        "RFPDocument",
        foreign_keys="RFPDocument.uploaded_by_user_id",
        back_populates="uploaded_by"
    )

    def __repr__(self):
        return f"<User(id={self.id}, email={self.email}, role={self.role}, status={self.status})>"
