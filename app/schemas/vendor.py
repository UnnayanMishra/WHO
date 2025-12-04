"""
Vendor Pydantic Schemas

Purpose:
    Pydantic models for vendor request/response validation (User Story #07)

    Separates database models (SQLAlchemy) from API models (Pydantic).

AI Context:
    All vendor data flowing through the API is validated by these schemas.
    Implements User Story #07 acceptance criteria for vendor management.

Usage:
    from app.schemas.vendor import VendorCreate, VendorResponse

    @app.post("/vendors", response_model=VendorResponse)
    async def create_vendor(vendor_data: VendorCreate):
        return vendor
"""

from pydantic import BaseModel, UUID4, Field, field_validator
from datetime import datetime
from typing import Optional, List


# ============================================================================
# Vendor Create/Update Schemas
# ============================================================================

class VendorCreate(BaseModel):
    """
    Schema for creating a new vendor (User Story #07)

    Fields:
    - vendor_name: Name of vendor/supplier (required, 3-255 chars)
    - contact_email: Optional contact email
    - contact_phone: Optional contact phone
    - notes: Optional additional notes

    Business Rules:
    - vendor_name must be unique per project
    - vendor_name must be 3-255 characters
    - Only RFP_MANAGER can add vendors
    """
    vendor_name: str = Field(
        ...,
        min_length=3,
        max_length=255,
        description="Vendor/supplier name (3-255 characters)"
    )
    contact_email: Optional[str] = Field(
        None,
        max_length=255,
        description="Vendor contact email address"
    )
    contact_phone: Optional[str] = Field(
        None,
        max_length=50,
        description="Vendor contact phone number"
    )
    notes: Optional[str] = Field(
        None,
        description="Additional notes about the vendor"
    )

    @field_validator('vendor_name')
    @classmethod
    def validate_vendor_name(cls, v: str) -> str:
        """Trim and validate vendor name"""
        v = v.strip()
        if len(v) < 3:
            raise ValueError("Vendor name must be at least 3 characters")
        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "vendor_name": "Acme Corporation",
                "contact_email": "contact@acme.com",
                "contact_phone": "+1-555-0123",
                "notes": "Preferred vendor for technical solutions"
            }
        }
    }


# ============================================================================
# Vendor Response Schemas
# ============================================================================

class UserBasicInfo(BaseModel):
    """Basic user information for vendor responses"""
    id: UUID4 = Field(..., description="User identifier")
    email: str = Field(..., description="User email")
    first_name: str = Field(..., description="User first name")
    last_name: str = Field(..., description="User last name")

    model_config = {
        "from_attributes": True
    }


class VendorResponse(BaseModel):
    """
    Schema for complete vendor response (User Story #07)

    Returned when getting vendor details or after creating a vendor.

    Fields:
    - id: Vendor identifier
    - project_id: Project this vendor belongs to
    - vendor_name: Vendor/supplier name
    - contact_email: Contact email address
    - contact_phone: Contact phone number
    - notes: Additional notes
    - added_by: User who added the vendor
    - proposal_count: Number of proposals from this vendor
    - created_at: When vendor was added
    - updated_at: Last update timestamp

    Business Rules:
    - Soft-deleted vendors excluded from responses
    - proposal_count includes only non-deleted proposals
    """
    id: UUID4 = Field(..., description="Vendor identifier")
    project_id: UUID4 = Field(..., description="Project identifier")
    vendor_name: str = Field(..., description="Vendor/supplier name")
    contact_email: Optional[str] = Field(None, description="Contact email")
    contact_phone: Optional[str] = Field(None, description="Contact phone")
    notes: Optional[str] = Field(None, description="Additional notes")
    added_by: UserBasicInfo = Field(..., description="User who added the vendor")
    proposal_count: int = Field(
        default=0,
        description="Number of proposals from this vendor"
    )
    created_at: datetime = Field(..., description="When vendor was added")
    updated_at: datetime = Field(..., description="Last update timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "project_id": "123e4567-e89b-12d3-a456-426614174001",
                "vendor_name": "Acme Corporation",
                "contact_email": "contact@acme.com",
                "contact_phone": "+1-555-0123",
                "notes": "Preferred vendor for technical solutions",
                "added_by": {
                    "id": "user-uuid-1",
                    "email": "manager@who.int",
                    "first_name": "John",
                    "last_name": "Manager"
                },
                "proposal_count": 3,
                "created_at": "2025-11-13T10:00:00Z",
                "updated_at": "2025-11-13T10:00:00Z"
            }
        }
    }


class VendorListItem(BaseModel):
    """
    Schema for vendor in list view (User Story #07)

    Simplified view for listing vendors in a project.

    Fields:
    - id: Vendor identifier
    - vendor_name: Vendor/supplier name
    - contact_email: Contact email
    - contact_phone: Contact phone
    - proposal_count: Number of proposals
    - added_by_name: Name of user who added vendor
    - created_at: When vendor was added
    """
    id: UUID4 = Field(..., description="Vendor identifier")
    vendor_name: str = Field(..., description="Vendor/supplier name")
    contact_email: Optional[str] = Field(None, description="Contact email")
    contact_phone: Optional[str] = Field(None, description="Contact phone")
    proposal_count: int = Field(
        default=0,
        description="Number of proposals from this vendor"
    )
    added_by_name: str = Field(..., description="Name of user who added vendor")
    created_at: datetime = Field(..., description="When vendor was added")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "vendor_name": "Acme Corporation",
                "contact_email": "contact@acme.com",
                "contact_phone": "+1-555-0123",
                "proposal_count": 3,
                "added_by_name": "John Manager",
                "created_at": "2025-11-13T10:00:00Z"
            }
        }
    }


class VendorListResponse(BaseModel):
    """
    Schema for vendor list response

    Returns list of vendors for a project.

    Fields:
    - vendors: List of vendors
    - total_count: Total number of vendors
    """
    vendors: List[VendorListItem] = Field(..., description="List of vendors")
    total_count: int = Field(..., description="Total number of vendors")

    model_config = {
        "json_schema_extra": {
            "example": {
                "vendors": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "vendor_name": "Acme Corporation",
                        "contact_email": "contact@acme.com",
                        "contact_phone": "+1-555-0123",
                        "proposal_count": 3,
                        "added_by_name": "John Manager",
                        "created_at": "2025-11-13T10:00:00Z"
                    },
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174002",
                        "vendor_name": "TechVendor Inc",
                        "contact_email": "sales@techvendor.com",
                        "contact_phone": "+1-555-0456",
                        "proposal_count": 2,
                        "added_by_name": "Jane Smith",
                        "created_at": "2025-11-13T11:00:00Z"
                    }
                ],
                "total_count": 2
            }
        }
    }
