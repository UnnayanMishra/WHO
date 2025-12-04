"""
Evaluation Criterion Schemas for RFP Evaluation Tool

Pydantic models for evaluation criterion request/response validation (User Story #04).
"""

from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field, field_validator
from enum import Enum


class CriterionStatus(str, Enum):
    """Criterion status enum for API"""
    ACTIVE = "active"
    INACTIVE = "inactive"


class CriterionCreate(BaseModel):
    """
    Schema for creating a new evaluation criterion

    Business Rules:
    - Name is required (3-200 characters)
    - System prompt is required (10-5000 characters for AI evaluation)
    - Name is trimmed and validated for non-empty content
    - Only Super Admin can create criteria
    """
    name: str = Field(
        ...,
        min_length=3,
        max_length=200,
        description="Criterion name (3-200 characters)"
    )
    system_prompt: str = Field(
        ...,
        min_length=10,
        max_length=5000,
        description="AI system prompt for evaluation (10-5000 characters)"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: str) -> str:
        """Validate and normalize criterion name"""
        v = v.strip()
        if not v:
            raise ValueError('Criterion name cannot be empty or whitespace')
        return v

    @field_validator('system_prompt')
    @classmethod
    def validate_system_prompt(cls, v: str) -> str:
        """Validate and normalize system prompt"""
        v = v.strip()
        if not v:
            raise ValueError('System prompt cannot be empty or whitespace')
        if len(v) < 10:
            raise ValueError('System prompt must be at least 10 characters')
        return v


class CriterionUpdate(BaseModel):
    """
    Schema for updating evaluation criterion

    Business Rules:
    - Name and system_prompt can be updated
    - Status is updated via separate endpoint (activate/deactivate)
    - All fields are optional (only provided fields are updated)
    - Only Super Admin can update criteria
    """
    name: Optional[str] = Field(
        None,
        min_length=3,
        max_length=200,
        description="Updated criterion name"
    )
    system_prompt: Optional[str] = Field(
        None,
        min_length=10,
        max_length=5000,
        description="Updated AI system prompt"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        """Validate and normalize criterion name if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError('Criterion name cannot be empty or whitespace')
        return v

    @field_validator('system_prompt')
    @classmethod
    def validate_system_prompt(cls, v: Optional[str]) -> Optional[str]:
        """Validate and normalize system prompt if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError('System prompt cannot be empty or whitespace')
            if len(v) < 10:
                raise ValueError('System prompt must be at least 10 characters')
        return v


class CriterionStatusUpdate(BaseModel):
    """
    Schema for activating/deactivating evaluation criterion

    Business Rules:
    - Only status can be changed via this endpoint
    - INACTIVE criteria remain in existing projects
    - INACTIVE criteria don't appear in new project setup dropdown
    - Only Super Admin can change criterion status
    """
    status: CriterionStatus = Field(
        ...,
        description="New status (active or inactive)"
    )


class CriterionResponse(BaseModel):
    """
    Schema for evaluation criterion response

    Includes all criterion fields plus optional computed fields.
    """
    id: UUID
    name: str
    system_prompt: str
    status: CriterionStatus
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime]

    # Optional: Include project count (computed field)
    active_projects_count: Optional[int] = Field(
        None,
        description="Number of active projects using this criterion"
    )

    model_config = {"from_attributes": True}


class CriterionListResponse(BaseModel):
    """
    Schema for criterion list response with pagination

    Used for the Evaluation Criteria Management table showing all criteria (active + inactive).
    """
    criteria: list[CriterionResponse]
    total: int = Field(..., description="Total number of criteria (all pages)")
    page: int = Field(..., description="Current page number")
    page_size: int = Field(..., description="Number of items per page")
