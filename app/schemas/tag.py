"""
Tag Pydantic Schemas

Purpose:
    Pydantic models for tag request/response validation (User Story #05)

    Separates database models (SQLAlchemy) from API models (Pydantic).

AI Context:
    All tag data flowing through the API is validated by these schemas.
    Implements User Story #05 acceptance criteria for tag management.

Usage:
    from app.schemas.tag import TagCreate, TagUpdate, TagResponse

    @app.post("/tags", response_model=TagResponse)
    async def create_tag(tag: TagCreate):
        return tag
"""

from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field, field_validator

from app.models.enums import TagStatus


class TagCreate(BaseModel):
    """
    Schema for creating a new tag

    Business Rules:
    - Name is required (3-200 characters)
    - Name is trimmed and validated for non-empty content
    - Only Super Admin can create tags via API
    - Project Managers can auto-create tags during proposal upload
    """
    name: str = Field(
        ...,
        min_length=3,
        max_length=200,
        description="Tag name (3-200 characters)"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: str) -> str:
        """Validate and normalize tag name"""
        v = v.strip()
        if not v:
            raise ValueError('Tag name cannot be empty or whitespace')
        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "name": "Financial Proposal"
            }
        }
    }


class TagUpdate(BaseModel):
    """
    Schema for updating tag

    Business Rules:
    - Name can be updated
    - Status is updated via separate endpoint (activate/deactivate)
    - All fields are optional (only provided fields are updated)
    - Only Super Admin can update tags
    """
    name: Optional[str] = Field(
        None,
        min_length=3,
        max_length=200,
        description="Updated tag name"
    )

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        """Validate and normalize tag name if provided"""
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError('Tag name cannot be empty or whitespace')
        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "name": "Updated Financial Proposal"
            }
        }
    }


class TagStatusUpdate(BaseModel):
    """
    Schema for activating/deactivating tag

    Business Rules:
    - Only status can be changed via this endpoint
    - INACTIVE tags remain on previously tagged proposals
    - INACTIVE tags don't appear in new proposal uploads
    - Only Super Admin can change tag status
    """
    status: TagStatus = Field(
        ...,
        description="New status (active or inactive)"
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "status": "inactive"
            }
        }
    }


class TagResponse(BaseModel):
    """
    Schema for tag response

    Includes all tag fields plus optional computed fields.
    """
    id: UUID = Field(..., description="Tag identifier")
    name: str = Field(..., description="Tag name")
    status: TagStatus = Field(..., description="Tag status")
    created_by_user_id: UUID = Field(..., description="User who created this tag")
    created_at: datetime = Field(..., description="Creation timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")
    deleted_at: Optional[datetime] = Field(None, description="Soft delete timestamp")

    # Optional: Include proposal count (computed field)
    proposals_count: Optional[int] = Field(
        None,
        description="Number of proposals using this tag"
    )

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "name": "Financial Proposal",
                "status": "active",
                "created_by_user_id": "admin-uuid-1",
                "created_at": "2025-01-18T10:00:00Z",
                "updated_at": "2025-01-18T10:00:00Z",
                "deleted_at": None,
                "proposals_count": 5
            }
        }
    }


class TagListResponse(BaseModel):
    """
    Schema for tag list response with pagination

    Used for the Tag Management table showing all tags (active + inactive).
    """
    tags: list[TagResponse] = Field(..., description="List of tags")
    total: int = Field(..., description="Total number of tags (all pages)")
    page: int = Field(..., description="Current page number")
    page_size: int = Field(..., description="Number of items per page")

    model_config = {
        "json_schema_extra": {
            "example": {
                "tags": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "name": "Financial Proposal",
                        "status": "active",
                        "created_by_user_id": "admin-uuid-1",
                        "created_at": "2025-01-18T10:00:00Z",
                        "updated_at": "2025-01-18T10:00:00Z",
                        "deleted_at": None,
                        "proposals_count": 5
                    },
                    {
                        "id": "223e4567-e89b-12d3-a456-426614174001",
                        "name": "Technical Documentation",
                        "status": "active",
                        "created_by_user_id": "admin-uuid-1",
                        "created_at": "2025-01-18T11:00:00Z",
                        "updated_at": "2025-01-18T11:00:00Z",
                        "deleted_at": None,
                        "proposals_count": 3
                    }
                ],
                "total": 2,
                "page": 1,
                "page_size": 20
            }
        }
    }

