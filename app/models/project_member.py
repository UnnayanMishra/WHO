"""
ProjectMember Model for RFP Evaluation Tool

Purpose:
    Junction table for Many-to-Many relationship between projects and users

    Supports:
    - User assignment to projects
    - Project-specific role assignment (PROJECT_MANAGER or PANEL_MEMBER)
    - Audit trail (who added member, when)

AI Context:
    This is a junction/bridge table that creates a Many-to-Many relationship:
    - One project can have multiple users (members)
    - One user can be member of multiple projects
    - Each membership has a project-specific role

    When RFP Manager adds a user to a project, they can assign role:
    - PROJECT_MANAGER (rfp_manager): Can edit project, manage members
    - PANEL_MEMBER (panel_member): Can view and evaluate only

Usage:
    from app.models.project_member import ProjectMember

    member = await db.execute(
        select(ProjectMember)
        .where(ProjectMember.project_id == project_id)
        .where(ProjectMember.user_id == user_id)
    )
"""

from sqlalchemy import Column, String, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.db.base import Base


class ProjectMember(Base):
    """
    ProjectMember junction table for user-project relationships

    Fields:
    - id: Unique membership identifier (UUID)
    - project_id: Foreign key to projects table
    - user_id: Foreign key to users table
    - project_role: Role within this project (rfp_manager or panel_member)
    - added_by_user_id: User who added this member (for audit)
    - added_at: When member was added

    Relationships:
    - project: The project this membership belongs to
    - user: The user who is a member
    - added_by: The user who added this member

    Constraints:
    - UNIQUE(project_id, user_id): One user can only be added once per project
    - CASCADE DELETE: If project deleted, remove all members
    - CASCADE DELETE: If user deleted, remove all memberships

    Indexes:
    - project_id (for finding all members of a project)
    - user_id (for finding all projects a user is member of)
    - project_role (for filtering by role)

    Business Rules:
    - One user can only be member of a project once (unique constraint)
    - When project creator creates project, they're automatically added as PROJECT_MANAGER
    - RFP Managers can add/remove members
    - Cannot remove project creator from project
    """

    __tablename__ = "project_members"

    # Primary key
    id = Column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique membership identifier"
    )

    # Foreign keys (Many-to-Many relationship)
    project_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="Project this membership belongs to"
    )
    user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="User who is a member"
    )

    # Member information
    project_role = Column(
        String(50),
        nullable=False,
        index=True,
        comment="Role: rfp_manager or panel_member"
    )

    # Audit fields
    added_by_user_id = Column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who added this member"
    )
    added_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        comment="When member was added"
    )

    # Unique constraint: one user per project
    __table_args__ = (
        UniqueConstraint('project_id', 'user_id', name='uq_project_members_project_user'),
    )

    # Relationships
    project = relationship(
        "Project",
        back_populates="members"
    )
    user = relationship(
        "User",
        foreign_keys=[user_id],
        back_populates="project_memberships"
    )
    added_by = relationship(
        "User",
        foreign_keys=[added_by_user_id]
    )

    def __repr__(self):
        return f"<ProjectMember(project_id={self.project_id}, user_id={self.user_id}, role={self.project_role})>"
