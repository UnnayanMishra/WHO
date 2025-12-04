"""
Vendor Proposal Pydantic Schemas

Purpose:
    Pydantic models for vendor proposal request/response validation (User Story #07)

    Separates database models (SQLAlchemy) from API models (Pydantic).

AI Context:
    All vendor proposal data flowing through the API is validated by these schemas.
    Implements User Story #07 acceptance criteria for proposal upload.

Usage:
    from app.schemas.vendor_proposal import ProposalUploadResponse, ProposalResponse

    @app.post("/proposals", response_model=ProposalUploadResponse)
    async def upload_proposal(file: UploadFile):
        return proposal
"""

from pydantic import BaseModel, UUID4, Field
from datetime import datetime
from typing import Optional, List

from app.models.rfp_document import VirusScanStatus
from app.schemas.tag import TagResponse


# ============================================================================
# Proposal Upload Schemas
# ============================================================================

class ProposalUploadResponse(BaseModel):
    """
    Schema for proposal upload response (User Story #07 + Tag Integration)

    Returned immediately after upload to Azure Blob Storage.

    Fields:
    - id: Proposal identifier
    - vendor_id: Vendor who submitted this proposal
    - project_id: Project this proposal belongs to
    - original_filename: Original uploaded filename
    - file_size_bytes: File size in bytes
    - file_size_mb: File size in MB (computed)
    - content_type: MIME type
    - sharepoint_url: Optional SharePoint URL
    - tags: List of tags associated with this proposal
    - virus_scan_status: Initial status (always 'clean' for MVP)
    - uploaded_at: Upload timestamp
    - message: Success message

    Business Rules:
    - virus_scan_status is always 'clean' (auto-approved for MVP)
    - Multiple files can be uploaded per vendor
    - Only RFP_MANAGER can upload proposals
    - Tags can be existing or auto-created during upload
    """
    id: UUID4 = Field(..., description="Proposal identifier")
    vendor_id: UUID4 = Field(..., description="Vendor identifier")
    project_id: UUID4 = Field(..., description="Project identifier")
    original_filename: str = Field(..., description="Original filename")
    file_size_bytes: int = Field(..., description="File size in bytes")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    sharepoint_url: Optional[str] = Field(None, description="SharePoint URL")
    tags: List[TagResponse] = Field(default_factory=list, description="Tags associated with this proposal")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    uploaded_at: datetime = Field(..., description="Upload timestamp")
    message: str = Field(..., description="Success message")

    model_config = {
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "vendor_id": "123e4567-e89b-12d3-a456-426614174001",
                "project_id": "123e4567-e89b-12d3-a456-426614174002",
                "original_filename": "acme_proposal.pdf",
                "file_size_bytes": 2048576,
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "sharepoint_url": "https://sharepoint.com/sites/rfp/documents/acme_proposal.pdf",
                "virus_scan_status": "clean",
                "uploaded_at": "2025-11-13T10:30:00Z",
                "message": "Proposal uploaded successfully"
            }
        }
    }


class UploadError(BaseModel):
    """
    Schema for individual file upload error in bulk upload

    Used when a file fails validation or upload in a bulk operation.

    Fields:
    - filename: Name of the file that failed
    - error_message: Detailed error message
    - error_code: Machine-readable error code
    """
    filename: str = Field(..., description="Name of file that failed")
    error_message: str = Field(..., description="Detailed error message")
    error_code: str = Field(..., description="Machine-readable error code")

    model_config = {
        "json_schema_extra": {
            "example": {
                "filename": "large_file.pdf",
                "error_message": "File size 15MB exceeds maximum allowed size of 10MB",
                "error_code": "FILE_TOO_LARGE"
            }
        }
    }


class BulkProposalUploadResponse(BaseModel):
    """
    Schema for bulk proposal upload response

    Returned when uploading multiple proposal documents.
    Uses all-or-nothing transaction: either all files succeed or all fail.

    Fields:
    - successful_uploads: List of successfully uploaded proposals
    - failed_uploads: List of files that failed (empty if all succeeded)
    - total_attempted: Total number of files in the request
    - total_uploaded: Number of files successfully uploaded
    - message: Summary message

    Business Rules:
    - All-or-nothing: If any file fails, entire operation rolls back
    - Transaction: All uploads wrapped in database transaction
    """
    successful_uploads: List[ProposalUploadResponse] = Field(
        ...,
        description="List of successfully uploaded proposals"
    )
    failed_uploads: List[UploadError] = Field(
        default_factory=list,
        description="List of files that failed (empty if all-or-nothing rollback)"
    )
    total_attempted: int = Field(..., description="Total number of files attempted")
    total_uploaded: int = Field(..., description="Number of files successfully uploaded")
    message: str = Field(..., description="Summary message")

    model_config = {
        "json_schema_extra": {
            "example": {
                "successful_uploads": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "vendor_id": "123e4567-e89b-12d3-a456-426614174001",
                        "project_id": "123e4567-e89b-12d3-a456-426614174002",
                        "original_filename": "acme_proposal_1.pdf",
                        "file_size_bytes": 2048576,
                        "file_size_mb": 1.95,
                        "content_type": "application/pdf",
                        "sharepoint_url": None,
                        "virus_scan_status": "clean",
                        "uploaded_at": "2025-11-13T10:30:00Z",
                        "message": "Proposal uploaded successfully"
                    },
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174003",
                        "vendor_id": "123e4567-e89b-12d3-a456-426614174001",
                        "project_id": "123e4567-e89b-12d3-a456-426614174002",
                        "original_filename": "acme_proposal_2.pdf",
                        "file_size_bytes": 3145728,
                        "file_size_mb": 3.0,
                        "content_type": "application/pdf",
                        "sharepoint_url": None,
                        "virus_scan_status": "clean",
                        "uploaded_at": "2025-11-13T10:30:01Z",
                        "message": "Proposal uploaded successfully"
                    }
                ],
                "failed_uploads": [],
                "total_attempted": 2,
                "total_uploaded": 2,
                "message": "Successfully uploaded 2 proposals"
            }
        }
    }


# ============================================================================
# Proposal Response Schemas
# ============================================================================

class UserBasicInfo(BaseModel):
    """Basic user information for proposal responses"""
    id: UUID4 = Field(..., description="User identifier")
    email: str = Field(..., description="User email")
    first_name: str = Field(..., description="User first name")
    last_name: str = Field(..., description="User last name")

    model_config = {
        "from_attributes": True
    }


class VendorBasicInfo(BaseModel):
    """Basic vendor information for proposal responses"""
    id: UUID4 = Field(..., description="Vendor identifier")
    vendor_name: str = Field(..., description="Vendor name")

    model_config = {
        "from_attributes": True
    }


class ProposalResponse(BaseModel):
    """
    Schema for complete proposal response (User Story #07 + Tag Integration)

    Returned when getting proposal details or listing proposals.

    Fields:
    - id: Proposal identifier
    - vendor: Vendor information
    - project_id: Project identifier
    - original_filename: Original uploaded filename
    - file_size_bytes: File size in bytes
    - file_size_mb: File size in MB (computed)
    - content_type: MIME type
    - sharepoint_url: SharePoint URL (if provided)
    - tags: List of tags associated with this proposal
    - virus_scan_status: Current scan status
    - virus_scan_result: Scan result details
    - virus_scanned_at: Scan completion timestamp
    - uploaded_by: User who uploaded the proposal
    - is_downloadable: Whether proposal can be downloaded
    - created_at: Upload timestamp
    - updated_at: Last update timestamp

    Business Rules:
    - is_downloadable = true (all auto-approved for MVP)
    - Soft-deleted proposals excluded from responses
    - Tags include full TagResponse objects
    """
    id: UUID4 = Field(..., description="Proposal identifier")
    vendor: VendorBasicInfo = Field(..., description="Vendor information")
    project_id: UUID4 = Field(..., description="Project identifier")
    original_filename: str = Field(..., description="Original filename")
    file_size_bytes: int = Field(..., description="File size in bytes")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    sharepoint_url: Optional[str] = Field(None, description="SharePoint URL")
    tags: List[TagResponse] = Field(default_factory=list, description="Tags associated with this proposal")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    virus_scan_result: Optional[str] = Field(None, description="Scan result details")
    virus_scanned_at: Optional[datetime] = Field(None, description="Scan completion time")
    uploaded_by: UserBasicInfo = Field(..., description="User who uploaded proposal")
    is_downloadable: bool = Field(..., description="Whether proposal can be downloaded")
    created_at: datetime = Field(..., description="Upload timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "vendor": {
                    "id": "123e4567-e89b-12d3-a456-426614174001",
                    "vendor_name": "Acme Corporation"
                },
                "project_id": "123e4567-e89b-12d3-a456-426614174002",
                "original_filename": "acme_proposal.pdf",
                "file_size_bytes": 2048576,
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "sharepoint_url": "https://sharepoint.com/sites/rfp/documents/acme_proposal.pdf",
                "virus_scan_status": "clean",
                "virus_scan_result": "Auto-approved (MVP placeholder)",
                "virus_scanned_at": "2025-11-13T10:30:00Z",
                "uploaded_by": {
                    "id": "user-uuid-1",
                    "email": "manager@who.int",
                    "first_name": "John",
                    "last_name": "Manager"
                },
                "is_downloadable": True,
                "created_at": "2025-11-13T10:30:00Z",
                "updated_at": "2025-11-13T10:30:00Z"
            }
        }
    }


class ProposalListItem(BaseModel):
    """
    Schema for proposal in list view (User Story #07 + Tag Integration)

    Simplified view for listing proposals for a vendor or project.

    Fields:
    - id: Proposal identifier
    - vendor_name: Vendor name (included for project-wide lists)
    - original_filename: Original filename
    - file_size_mb: File size in MB
    - content_type: MIME type
    - tags: List of tag names (simplified for list view)
    - virus_scan_status: Scan status
    - sharepoint_url: SharePoint URL (if provided)
    - uploaded_by_name: Name of uploader
    - is_downloadable: Whether proposal can be downloaded
    - created_at: Upload timestamp
    """
    id: UUID4 = Field(..., description="Proposal identifier")
    vendor_name: str = Field(..., description="Vendor name")
    original_filename: str = Field(..., description="Original filename")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    tags: List[str] = Field(default_factory=list, description="Tag names (simplified for list view)")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    sharepoint_url: Optional[str] = Field(None, description="SharePoint URL")
    uploaded_by_name: str = Field(..., description="Name of uploader")
    is_downloadable: bool = Field(..., description="Whether proposal can be downloaded")
    created_at: datetime = Field(..., description="Upload timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "vendor_name": "Acme Corporation",
                "original_filename": "acme_proposal.pdf",
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "virus_scan_status": "clean",
                "sharepoint_url": "https://sharepoint.com/sites/rfp/documents/acme_proposal.pdf",
                "uploaded_by_name": "John Manager",
                "is_downloadable": True,
                "created_at": "2025-11-13T10:30:00Z"
            }
        }
    }


class ProposalListResponse(BaseModel):
    """
    Schema for proposal list response

    Returns list of proposals for a vendor or project.

    Fields:
    - proposals: List of proposals
    - total_count: Total number of proposals
    """
    proposals: List[ProposalListItem] = Field(..., description="List of proposals")
    total_count: int = Field(..., description="Total number of proposals")

    model_config = {
        "json_schema_extra": {
            "example": {
                "proposals": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "vendor_name": "Acme Corporation",
                        "original_filename": "acme_proposal.pdf",
                        "file_size_mb": 1.95,
                        "content_type": "application/pdf",
                        "virus_scan_status": "clean",
                        "sharepoint_url": None,
                        "uploaded_by_name": "John Manager",
                        "is_downloadable": True,
                        "created_at": "2025-11-13T10:30:00Z"
                    },
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174001",
                        "vendor_name": "TechVendor Inc",
                        "original_filename": "techvendor_proposal.pdf",
                        "file_size_mb": 2.5,
                        "content_type": "application/pdf",
                        "virus_scan_status": "clean",
                        "sharepoint_url": "https://sharepoint.com/sites/rfp/documents/techvendor.pdf",
                        "uploaded_by_name": "Jane Smith",
                        "is_downloadable": True,
                        "created_at": "2025-11-13T11:00:00Z"
                    }
                ],
                "total_count": 2
            }
        }
    }
