"""
Evaluation Criterion Model

Represents evaluation criteria used for RFP assessments.
Super Admin can create, edit, activate/deactivate criteria with AI system prompts.
"""

from datetime import datetime
from typing import Optional
from uuid import uuid4
from sqlalchemy import String, Text, DateTime, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER

from app.db.base import Base


class EvaluationCriterion(Base):
    """
    Evaluation Criterion Model

    Stores evaluation criteria that can be used for RFP assessments.
    Each criterion includes a system prompt for AI-driven evaluation.

    Business Rules:
    - Only Super Admin can manage criteria
    - Criterion names must be unique
    - Cannot delete criteria used in active projects
    - Inactive criteria don't appear in new project setup but remain in existing projects
    - All criteria have soft delete support
    """

    __tablename__ = "evaluation_criteria"

    # Primary Key
    id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        primary_key=True,
        default=uuid4,
        nullable=False,
        comment="Unique identifier for evaluation criterion"
    )

    # Criterion Details
    name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
        unique=True,
        index=True,
        comment="Unique criterion name"
    )

    system_prompt: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="AI system prompt for criterion evaluation"
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        index=True,
        comment="Criterion status: 'active' or 'inactive'"
    )

    # Audit Fields
    created_by_user_id: Mapped[UNIQUEIDENTIFIER] = mapped_column(
        UNIQUEIDENTIFIER,
        ForeignKey("users.id", ondelete="NO ACTION"),
        nullable=False,
        comment="User who created this criterion"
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

    # Future: When projects start using criteria, add:
    # project_criteria = relationship("ProjectCriterion", back_populates="criterion")

    def __repr__(self) -> str:
        return f"<EvaluationCriterion(id={self.id}, name='{self.name}', status='{self.status}')>"

    # Indexes are created in migration for better control
    __table_args__ = (
        Index('ix_evaluation_criteria_name', 'name'),
        Index('ix_evaluation_criteria_status', 'status'),
        Index('ix_evaluation_criteria_deleted_at', 'deleted_at'),
    )
