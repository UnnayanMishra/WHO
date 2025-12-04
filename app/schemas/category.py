"""
Category Schemas for RFP Evaluation Tool

Pydantic models for category request/response validation.
"""

from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field, field_validator
from enum import Enum


class CategoryStatus(str, Enum):
    """Category status enum for API"""
    ACTIVE = "active"
    INACTIVE = "inactive"


class CategoryCreate(BaseModel):
    """
    Schema for creating a new category

    Business Rules:
    - Name is required (3-100 characters)
    - Description is optional (max 500 characters)
    - Name is trimmed and validated for non-empty content
    """
    name: str = Field(
        ...,
        min_length=3,
        max_length=100,
        description="Category name (3-100 characters)"
    )
    description: Optional[str] = Field(
        None,
        max_length=500,
        description="Optional category description"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: str) -> str:
        """Validate and normalize category name"""
        v = v.strip()
        if not v:
            raise ValueError('Category name cannot be empty or whitespace')
        return v

    @field_validator('description')
    @classmethod
    def validate_description(cls, v: Optional[str]) -> Optional[str]:
        """Normalize description if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                return None
        return v


class CategoryUpdate(BaseModel):
    """
    Schema for updating category (name and description only)

    Business Rules:
    - Only name and description can be updated via this endpoint
    - Status is updated via separate endpoint (activate/deactivate)
    - All fields are optional (only provided fields are updated)
    """
    name: Optional[str] = Field(
        None,
        min_length=3,
        max_length=100,
        description="Updated category name"
    )
    description: Optional[str] = Field(
        None,
        max_length=500,
        description="Updated description"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        """Validate and normalize category name if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError('Category name cannot be empty or whitespace')
        return v

    @field_validator('description')
    @classmethod
    def validate_description(cls, v: Optional[str]) -> Optional[str]:
        """Normalize description if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                return None
        return v


class CategoryStatusUpdate(BaseModel):
    """
    Schema for activating/deactivating category

    Business Rules:
    - Only status can be changed via this endpoint
    - INACTIVE categories remain linked to existing projects
    - INACTIVE categories don't appear in project creation dropdown
    """
    status: CategoryStatus = Field(
        ...,
        description="New status (active or inactive)"
    )


class CategoryResponse(BaseModel):
    """
    Schema for category response

    Includes all category fields plus optional computed fields like project_count.
    """
    id: UUID
    name: str
    description: Optional[str]
    status: CategoryStatus
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime]

    # Optional: Include project count (computed field)
    project_count: Optional[int] = Field(
        None,
        description="Number of active projects using this category"
    )

    model_config = {"from_attributes": True}


class CategoryListResponse(BaseModel):
    """
    Schema for category list response with pagination

    Used for the Category Management table which shows all categories (active + inactive).
    """
    categories: list[CategoryResponse]
    total: int = Field(..., description="Total number of categories (all pages)")
    page: int = Field(..., description="Current page number")
    page_size: int = Field(..., description="Number of items per page")
