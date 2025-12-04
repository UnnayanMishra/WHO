"""
RFP Document Pydantic Schemas

Purpose:
    Pydantic models for RFP document request/response validation (User Story #06)

    Separates database models (SQLAlchemy) from API models (Pydantic).

AI Context:
    All document data flowing through the API is validated by these schemas.
    Implements User Story #06 acceptance criteria for document upload.

Usage:
    from app.schemas.rfp_document import DocumentUploadResponse, DocumentResponse

    @app.post("/documents", response_model=DocumentUploadResponse)
    async def upload_document(file: UploadFile):
        return document
"""

from pydantic import BaseModel, UUID4, Field, field_validator
from datetime import datetime
from typing import Optional, List

from app.models.rfp_document import VirusScanStatus


# ============================================================================
# Document Upload Schemas
# ============================================================================

class DocumentUploadResponse(BaseModel):
    """
    Schema for document upload response (User Story #06)

    Returned immediately after upload to Azure Blob Storage.

    Fields:
    - id: Document identifier
    - project_id: Project this document belongs to
    - original_filename: Original uploaded filename
    - file_size_bytes: File size in bytes
    - file_size_mb: File size in MB (computed)
    - content_type: MIME type
    - virus_scan_status: Initial status (always 'pending')
    - uploaded_at: Upload timestamp
    - message: Success message

    Business Rules:
    - virus_scan_status is always 'pending' on upload
    - File must be scanned before download
    - First document triggers project status transition
    """
    id: UUID4 = Field(..., description="Document identifier")
    project_id: UUID4 = Field(..., description="Project identifier")
    original_filename: str = Field(..., description="Original filename")
    file_size_bytes: int = Field(..., description="File size in bytes")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    uploaded_at: datetime = Field(..., description="Upload timestamp")
    message: str = Field(..., description="Success message")

    model_config = {
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "project_id": "123e4567-e89b-12d3-a456-426614174001",
                "original_filename": "vendor_proposal.pdf",
                "file_size_bytes": 2048576,
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "virus_scan_status": "pending",
                "uploaded_at": "2025-11-11T10:30:00Z",
                "message": "Document uploaded successfully. Virus scan in progress."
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
                "error_message": "File size 150MB exceeds maximum allowed size of 100MB",
                "error_code": "FILE_TOO_LARGE"
            }
        }
    }


class BulkUploadResponse(BaseModel):
    """
    Schema for bulk document upload response

    Returned when uploading multiple documents (1-10 files).
    Uses all-or-nothing transaction: either all files succeed or all fail.

    Fields:
    - successful_uploads: List of successfully uploaded documents
    - failed_uploads: List of files that failed (empty if all succeeded)
    - total_attempted: Total number of files in the request
    - total_uploaded: Number of files successfully uploaded
    - message: Summary message

    Business Rules:
    - All-or-nothing: If any file fails, entire operation rolls back
    - Rate limiting: Each file counts toward rate limit
    - Transaction: All uploads wrapped in database transaction
    """
    successful_uploads: List[DocumentUploadResponse] = Field(
        ...,
        description="List of successfully uploaded documents"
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
                        "project_id": "123e4567-e89b-12d3-a456-426614174001",
                        "original_filename": "vendor_proposal_1.pdf",
                        "file_size_bytes": 2048576,
                        "file_size_mb": 1.95,
                        "content_type": "application/pdf",
                        "virus_scan_status": "pending",
                        "uploaded_at": "2025-11-11T10:30:00Z",
                        "message": "Document uploaded successfully"
                    },
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174002",
                        "project_id": "123e4567-e89b-12d3-a456-426614174001",
                        "original_filename": "vendor_proposal_2.pdf",
                        "file_size_bytes": 3145728,
                        "file_size_mb": 3.0,
                        "content_type": "application/pdf",
                        "virus_scan_status": "pending",
                        "uploaded_at": "2025-11-11T10:30:01Z",
                        "message": "Document uploaded successfully"
                    }
                ],
                "failed_uploads": [],
                "total_attempted": 2,
                "total_uploaded": 2,
                "message": "Successfully uploaded 2 documents"
            }
        }
    }


# ============================================================================
# Document Response Schemas
# ============================================================================

class UserBasicInfo(BaseModel):
    """Basic user information for document responses"""
    id: UUID4 = Field(..., description="User identifier")
    email: str = Field(..., description="User email")
    first_name: str = Field(..., description="User first name")
    last_name: str = Field(..., description="User last name")

    model_config = {
        "from_attributes": True
    }


class DocumentResponse(BaseModel):
    """
    Schema for complete document response (User Story #06)

    Returned when getting document details or listing documents.

    Fields:
    - id: Document identifier
    - project_id: Project this document belongs to
    - original_filename: Original uploaded filename
    - file_size_bytes: File size in bytes
    - file_size_mb: File size in MB (computed)
    - content_type: MIME type
    - virus_scan_status: Current scan status
    - virus_scan_result: Scan result details (if completed)
    - virus_scanned_at: Scan completion timestamp
    - uploaded_by: User who uploaded the document
    - is_downloadable: Whether document can be downloaded
    - created_at: Upload timestamp
    - updated_at: Last update timestamp

    Business Rules:
    - is_downloadable = true only if virus_scan_status = 'clean'
    - virus_scan_result shown only if scan completed
    - Soft-deleted documents excluded from responses
    """
    id: UUID4 = Field(..., description="Document identifier")
    project_id: UUID4 = Field(..., description="Project identifier")
    original_filename: str = Field(..., description="Original filename")
    file_size_bytes: int = Field(..., description="File size in bytes")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    virus_scan_result: Optional[str] = Field(None, description="Scan result details")
    virus_scanned_at: Optional[datetime] = Field(None, description="Scan completion time")
    uploaded_by: UserBasicInfo = Field(..., description="User who uploaded document")
    is_downloadable: bool = Field(..., description="Whether document can be downloaded")
    created_at: datetime = Field(..., description="Upload timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "project_id": "123e4567-e89b-12d3-a456-426614174001",
                "original_filename": "vendor_proposal.pdf",
                "file_size_bytes": 2048576,
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "virus_scan_status": "clean",
                "virus_scan_result": "No threats detected",
                "virus_scanned_at": "2025-11-11T10:31:00Z",
                "uploaded_by": {
                    "id": "user-uuid-1",
                    "email": "manager@who.int",
                    "first_name": "John",
                    "last_name": "Manager"
                },
                "is_downloadable": True,
                "created_at": "2025-11-11T10:30:00Z",
                "updated_at": "2025-11-11T10:31:00Z"
            }
        }
    }


class DocumentListItem(BaseModel):
    """
    Schema for document in list view (User Story #06)

    Simplified view for listing documents in a project.

    Fields:
    - id: Document identifier
    - original_filename: Original filename
    - file_size_mb: File size in MB
    - content_type: MIME type
    - virus_scan_status: Scan status
    - uploaded_by_name: Name of uploader
    - is_downloadable: Whether document can be downloaded
    - created_at: Upload timestamp
    """
    id: UUID4 = Field(..., description="Document identifier")
    original_filename: str = Field(..., description="Original filename")
    file_size_mb: float = Field(..., description="File size in MB")
    content_type: str = Field(..., description="MIME type")
    virus_scan_status: VirusScanStatus = Field(..., description="Virus scan status")
    uploaded_by_name: str = Field(..., description="Name of uploader")
    is_downloadable: bool = Field(..., description="Whether document can be downloaded")
    created_at: datetime = Field(..., description="Upload timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "original_filename": "vendor_proposal.pdf",
                "file_size_mb": 1.95,
                "content_type": "application/pdf",
                "virus_scan_status": "clean",
                "uploaded_by_name": "John Manager",
                "is_downloadable": True,
                "created_at": "2025-11-11T10:30:00Z"
            }
        }
    }


# ============================================================================
# File Validation Schema
# ============================================================================

class FileValidationResult(BaseModel):
    """
    Schema for file validation results

    Used internally by upload service to validate files before upload.

    Fields:
    - is_valid: Whether file passes validation
    - error_message: Error message if validation failed
    - file_size_bytes: File size in bytes
    - content_type: Detected MIME type
    """
    is_valid: bool = Field(..., description="Whether file is valid")
    error_message: Optional[str] = Field(None, description="Error message if invalid")
    file_size_bytes: int = Field(..., description="File size in bytes")
    content_type: str = Field(..., description="Detected MIME type")

    model_config = {
        "json_schema_extra": {
            "example": {
                "is_valid": True,
                "error_message": None,
                "file_size_bytes": 2048576,
                "content_type": "application/pdf"
            }
        }
    }


# ============================================================================
# Virus Scan Update Schema
# ============================================================================

class VirusScanUpdate(BaseModel):
    """
    Schema for updating virus scan status (internal use)

    Used by background jobs or webhooks to update scan results.

    Fields:
    - virus_scan_status: New scan status
    - virus_scan_result: Scan result details
    """
    virus_scan_status: VirusScanStatus = Field(..., description="New scan status")
    virus_scan_result: Optional[str] = Field(None, description="Scan result details")

    @field_validator('virus_scan_result')
    @classmethod
    def validate_result_required_for_terminal_states(cls, v: Optional[str], info) -> Optional[str]:
        """Require scan result for terminal states (clean, infected, failed)"""
        status = info.data.get('virus_scan_status')
        terminal_states = [
            VirusScanStatus.CLEAN,
            VirusScanStatus.INFECTED,
            VirusScanStatus.FAILED
        ]

        if status in terminal_states and not v:
            raise ValueError(f"virus_scan_result is required for status '{status.value}'")

        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "virus_scan_status": "clean",
                "virus_scan_result": "No threats detected"
            }
        }
    }
