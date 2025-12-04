"""
Project Model for RFP Evaluation Tool

Purpose:
    SQLAlchemy model for RFP projects with lifecycle management

    Supports:
    - Project creation and management
    - Status lifecycle (New → In Progress → Completed)
    - Soft delete functionality
    - Member access control

AI Context:
    Projects are created by RFP Managers and have automatic status transitions.
    Status changes when RFP is uploaded (→ In Progress) or report exported (→ Completed).
    Only projects in "new" status can be deleted.

Usage:
    from app.models.project import Project, ProjectStatus, ProjectRole, RFPType

    project = await db.execute(select(Project).where(Project.id == project_id))
"""

from sqlalchemy import Column, String, Date, DateTime, ForeignKey, Text
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime, date
import uuid
import enum

from app.db.base import Base


class ProjectStatus(str, enum.Enum):
    """
    Project lifecycle status

    Status transitions are automatic based on user actions:
    - NEW: When project is created
    - IN_PROGRESS: When first RFP document is uploaded
    - COMPLETED: When adjudication report is exported

    Transitions: NEW → IN_PROGRESS → COMPLETED (one-way only)

    Business Rules:
    - Projects can only be deleted when status = NEW
    - Projects cannot be edited when status = COMPLETED
    """
    NEW = "new"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class ProjectRole(str, enum.Enum):
    """
    User role within a specific project

    PROJECT_MANAGER: Can edit/delete project, manage members, upload documents
    PANEL_MEMBER: Can view project, evaluate proposals, but cannot edit

    Note: This is project-specific role, separate from system role (UserRole)
    An RFP Manager can add users with either role to their project.
    """
    PROJECT_MANAGER = "rfp_manager"  # Matches user story terminology
    PANEL_MEMBER = "panel_member"


class RFPType(str, enum.Enum):
    """
    Type of RFP evaluation

    TECHNICAL: Technical evaluation focus (specs, features, capabilities)
    COMMERCIAL: Commercial/pricing evaluation focus (cost, payment terms)
    MIXED: Both technical and commercial evaluation
    """
    TECHNICAL = "technical"
    COMMERCIAL = "commercial"
    MIXED = "mixed"


class Project(Base):
    """
    Project model for RFP evaluations

    Fields:
    - id: Unique project identifier (UUID)
    - name: Project name (3-255 characters, required)
    - description: Detailed project description (optional)
    - due_date: Project deadline (cannot be in past)
    - rfp_type: Type of RFP (technical, commercial, mixed)
    - status: Current status (new, in_progress, completed)
    - created_by_user_id: User who created the project
    - created_at, updated_at: Audit timestamps
    - deleted_at: Soft delete timestamp (NULL = not deleted)

    Relationships:
    - created_by: User who created the project (many-to-one)
    - members: List of project members (one-to-many)

    Business Rules:
    - Can only delete if status = NEW
    - Cannot edit if status = COMPLETED
    - Due date cannot be in the past
    - Name must be 3-255 characters
    - New projects appear at top of list (sorted by created_at DESC)

    Indexes:
    - created_by_user_id (for filtering user's projects)
    - status (for status-based filtering)
    - rfp_type (for type-based filtering)
    - due_date (for sorting by deadline)
    - deleted_at (for excluding deleted projects)
    """

    __tablename__ = "projects"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique project identifier"
    )

    # Project information
    name = Column(
        String(255),
        nullable=False,
        index=True,
        comment="Project name (3-255 characters)"
    )
    description = Column(
        Text,
        nullable=True,
        comment="Detailed project description"
    )
    due_date = Column(
        Date,
        nullable=False,
        index=True,
        comment="Project deadline (cannot be in past)"
    )
    rfp_type = Column(
        String(50),
        nullable=True,  # Changed to nullable for migration
        index=True,
        comment="Type: technical, commercial, mixed (DEPRECATED - use category_id)"
    )

    # Category (replaces rfp_type)
    category_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("categories.id", ondelete="RESTRICT"),
        nullable=True,  # Initially nullable for migration, will be NOT NULL later
        index=True,
        comment="Foreign key to categories table"
    )

    # Status (lifecycle)
    status = Column(
        String(50),
        nullable=False,
        default=ProjectStatus.NEW.value,
        index=True,
        comment="Status: new, in_progress, completed"
    )

    # Relationships
    created_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        index=True,
        comment="User who created this project"
    )

    # Audit fields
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
    deleted_at = Column(
        DateTime,
        nullable=True,
        index=True,
        comment="Soft delete timestamp (NULL = not deleted)"
    )

    # Relationships
    created_by = relationship(
        "User",
        foreign_keys=[created_by_user_id],
        back_populates="created_projects"
    )
    category = relationship(
        "Category",
        back_populates="projects",
        foreign_keys=[category_id]
    )
    members = relationship(
        "ProjectMember",
        back_populates="project",
        cascade="all, delete-orphan"
    )
    documents = relationship(
        "RFPDocument",
        back_populates="project",
        cascade="all, delete-orphan"
    )
    vendors = relationship(
        "Vendor",
        back_populates="project",
        cascade="all, delete-orphan"
    )
    vendor_proposals = relationship(
        "VendorProposal",
        back_populates="project",
        cascade="all, delete-orphan"
    )
    eligibility_criteria = relationship(
        "EligibilityCriterion",
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="EligibilityCriterion.display_order"
    )
    eligibility_tests = relationship(
        "ProposalEligibilityTest",
        back_populates="project",
        cascade="all, delete-orphan"
    )

    def __repr__(self):
        return f"<Project(id={self.id}, name={self.name}, status={self.status})>"

    @property
    def is_deletable(self) -> bool:
        """
        Check if project can be deleted

        Returns:
            bool: True if status is NEW and not already deleted
        """
        return self.status == ProjectStatus.NEW.value and self.deleted_at is None

    @property
    def is_editable(self) -> bool:
        """
        Check if project can be edited

        Returns:
            bool: True if status is not COMPLETED and not deleted
        """
        return self.status != ProjectStatus.COMPLETED.value and self.deleted_at is None

    def can_transition_to(self, new_status: ProjectStatus) -> bool:
        """
        Check if project can transition to new status

        Valid transitions:
        - NEW → IN_PROGRESS
        - IN_PROGRESS → COMPLETED
        - No backwards transitions allowed

        Args:
            new_status: Target status

        Returns:
            bool: True if transition is valid
        """
        current = ProjectStatus(self.status)

        if current == ProjectStatus.NEW and new_status == ProjectStatus.IN_PROGRESS:
            return True
        if current == ProjectStatus.IN_PROGRESS and new_status == ProjectStatus.COMPLETED:
            return True
        if current == new_status:  # Same status (no change)
            return True

        return False  # All other transitions are invalid
