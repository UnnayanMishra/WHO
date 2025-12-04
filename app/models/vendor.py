"""
Vendor Model for RFP Generation Tool

Purpose:
    SQLAlchemy model for vendors participating in RFP projects

    Supports:
    - Vendor registration per project
    - Vendor contact information
    - Unique vendor names per project
    - Proposal association

AI Context:
    Each vendor belongs to a specific project and can submit multiple proposals.
    Vendor names must be unique within a project.

Usage:
    from app.models.vendor import Vendor

    vendor = await db.execute(select(Vendor).where(Vendor.project_id == project_id))
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, Index, UniqueConstraint
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class Vendor(Base):
    """
    Vendor Model

    Represents a vendor/supplier participating in an RFP project.
    Each vendor can submit multiple proposal documents.

    Relationships:
        - project: Many-to-one with Project (CASCADE delete)
        - added_by: Many-to-one with User (NO ACTION)
        - proposals: One-to-many with VendorProposal (CASCADE delete)

    Business Rules:
        - Vendor name must be unique per project (for non-deleted records)
        - Vendors are soft-deleted when project is deleted
        - Contact information is optional
    """

    __tablename__ = "vendors"

    # Primary Key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        nullable=False,
        comment="Unique identifier for vendor"
    )

    # Foreign Keys
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="Project this vendor belongs to"
    )

    added_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who added this vendor"
    )

    # Vendor Information
    vendor_name = Column(
        String(255),
        nullable=False,
        index=True,
        comment="Name of the vendor/supplier"
    )

    contact_email = Column(
        String(255),
        nullable=True,
        comment="Vendor contact email address"
    )

    contact_phone = Column(
        String(50),
        nullable=True,
        comment="Vendor contact phone number"
    )

    notes = Column(
        String(None),  # NVARCHAR(MAX) in SQL Server
        nullable=True,
        comment="Additional notes about the vendor"
    )

    # Timestamps
    created_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        comment="Timestamp when vendor was added"
    )

    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        comment="Timestamp when vendor was last updated"
    )

    # Soft Delete
    deleted_at = Column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp"
    )

    # Relationships
    project = relationship(
        "Project",
        back_populates="vendors",
        lazy="selectin"
    )

    added_by = relationship(
        "User",
        foreign_keys=[added_by_user_id],
        lazy="selectin"
    )

    proposals = relationship(
        "VendorProposal",
        back_populates="vendor",
        cascade="all, delete-orphan",
        lazy="selectin"
    )

    # Table Args - Unique constraint and indexes
    __table_args__ = (
        UniqueConstraint(
            'project_id',
            'vendor_name',
            name='uq_vendor_name_per_project',
            # Note: SQL Server doesn't support filtered unique constraints in SQLAlchemy
            # We'll enforce uniqueness in application logic for non-deleted records
        ),
        Index('ix_vendors_project_id', 'project_id'),
        Index('ix_vendors_vendor_name', 'vendor_name'),
        Index('ix_vendors_deleted_at', 'deleted_at'),
    )

    def __repr__(self):
        return f"<Vendor(id={self.id}, name={self.vendor_name}, project_id={self.project_id})>"
