from datetime import datetime
from typing import Optional, TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import String, DateTime, Text, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.project import Project
    from app.models.user import User


class Category(Base):
    """
    RFP Category Model (System-level, managed by Super Admin)

    Categories replace the old rfp_type enum (TECHNICAL, COMMERCIAL, MIXED).
    Super Admin can create, edit, activate/deactivate, and delete categories.

    Business Rules:
    - Category name must be unique (case-insensitive)
    - Only ADMIN can manage categories
    - INACTIVE categories remain linked to existing projects
    - INACTIVE categories don't appear in new project dropdown
    - Cannot delete if linked to any active project
    - Soft delete supported (deleted_at)
    """

    __tablename__ = "categories"

    # Primary Key
    id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid4,
        comment="Unique identifier for the category"
    )

    # Category Details
    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        unique=True,
        index=True,
        comment="Category name (e.g., 'Technical', 'Commercial')"
    )

    description: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
        comment="Optional description of the category"
    )

    # Status
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        index=True,
        comment="Category status: 'active' or 'inactive'"
    )

    # Audit Fields
    created_by_user_id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who created this category"
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="Timestamp when category was created"
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        comment="Timestamp when category was last updated"
    )

    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp"
    )

    # Relationships
    projects = relationship(
        "Project",
        back_populates="category",
        foreign_keys="Project.category_id"
    )

    created_by = relationship(
        "User",
        foreign_keys=[created_by_user_id]
    )

    def __repr__(self) -> str:
        return f"<Category(id={self.id}, name='{self.name}', status={self.status})>"
