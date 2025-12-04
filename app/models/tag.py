"""
Tag Model for RFP Evaluation Tool

Purpose:
    SQLAlchemy model for tags used to classify vendor proposal documents

    Supports:
    - Tag creation and management
    - Many-to-many relationship with vendor proposals
    - Status lifecycle (active/inactive)
    - Soft delete functionality

AI Context:
    Tags are created by Super Admin or auto-created by Project Managers during proposal upload.
    Tags can be associated with multiple vendor proposals.
    Inactive tags don't appear in new uploads but remain on existing proposals.

Usage:
    from app.models.tag import Tag, vendor_proposal_tags

    tag = await db.execute(select(Tag).where(Tag.id == tag_id))
"""

from datetime import datetime
from typing import Optional
from uuid import uuid4
from sqlalchemy import String, DateTime, ForeignKey, Table, Column, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER

from app.db.base import Base


# Junction table for many-to-many relationship between tags and vendor proposals
vendor_proposal_tags = Table(
    "vendor_proposal_tags",
    Base.metadata,
    Column(
        "vendor_proposal_id",
        UNIQUEIDENTIFIER,
        ForeignKey("vendor_proposals.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
        comment="Vendor proposal identifier"
    ),
    Column(
        "tag_id",
        UNIQUEIDENTIFIER,
        ForeignKey("tags.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
        comment="Tag identifier"
    ),
    Index('ix_vendor_proposal_tags_proposal_id', 'vendor_proposal_id'),
    Index('ix_vendor_proposal_tags_tag_id', 'tag_id'),
)


class Tag(Base):
    """
    Tag Model

    Stores tags that can be used to classify vendor proposal documents.
    Each tag can be associated with multiple proposals.

    Business Rules:
    - Only Super Admin can manage tags (create, update, delete, activate/deactivate)
    - Project Managers can auto-create tags during proposal upload
    - Tag names must be unique (case-insensitive)
    - Cannot delete tags used by any proposals
    - Inactive tags don't appear in new uploads but remain on existing proposals
    - All tags have soft delete support
    """

    __tablename__ = "tags"

    # Primary Key
    id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid4,
        nullable=False,
        comment="Unique identifier for tag"
    )

    # Tag Details
    name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
        unique=True,
        index=True,
        comment="Unique tag name (case-insensitive uniqueness enforced in application)"
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        index=True,
        comment="Tag status: 'active' or 'inactive'"
    )

    # Audit Fields
    created_by_user_id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who created this tag"
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="Record creation timestamp"
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        comment="Record last update timestamp"
    )

    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp (NULL = not deleted)"
    )

    # Relationships
    created_by = relationship(
        "User",
        foreign_keys=[created_by_user_id],
        lazy="joined"
    )

    # Many-to-many relationship with vendor proposals
    proposals = relationship(
        "VendorProposal",
        secondary=vendor_proposal_tags,
        back_populates="tags",
        lazy="selectin"
    )

    def __repr__(self) -> str:
        return f"<Tag(id={self.id}, name='{self.name}', status='{self.status}')>"

    # Indexes are created in migration for better control
    __table_args__ = (
        Index('ix_tags_name', 'name'),
        Index('ix_tags_status', 'status'),
        Index('ix_tags_deleted_at', 'deleted_at'),
    )

