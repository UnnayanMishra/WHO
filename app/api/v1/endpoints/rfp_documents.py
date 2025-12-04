"""
RFP Document API Endpoints

Purpose:
    Action-based API endpoints for RFP document management (User Story #06)

    Implements:
    - POST /upload_document/{project_id} - Upload document (PROJECT_MANAGER only)
    - GET /list_documents/{project_id} - List documents (Any member)
    - GET /get_document/{project_id}/{document_id} - Get document details (Any member)
    - GET /download_document/{project_id}/{document_id} - Download document (Any member, CLEAN only)
    - DELETE /delete_document/{project_id}/{document_id} - Delete document (PROJECT_MANAGER only)

AI Context:
    Implements User Story #06 with RBAC.
    Uses action-based naming convention with flat structure.

Usage:
    Router is registered in app/api/v1/__init__.py as /api/v1
"""

from fastapi import APIRouter, Depends, File, UploadFile, status, Request, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Union
import uuid
import logging
from io import BytesIO

from app.db.base import get_db
from app.core.dependencies import (
    get_current_active_user,
    get_current_project_member,
    get_current_project_manager
)
from app.models.user import User
from app.models.project_member import ProjectMember
from app.services.rfp_document import RFPDocumentService
from app.db.repositories.rfp_extraction import RFPExtractionRepository
from app.schemas.rfp_document import (
    DocumentUploadResponse,
    DocumentResponse,
    DocumentListItem,
    BulkUploadResponse
)
from app.schemas.rfp_extraction import ExtractionResponse
import json
from app.core.config import settings

logger = logging.getLogger("rfp_tool.api.rfp_documents")

router = APIRouter()


@router.post(
    "/upload_document/{project_id}",
    response_model=Union[DocumentUploadResponse, BulkUploadResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload document(s) to project",
    description="Upload RFP document(s). Supports 1-10 files per request. Only PROJECT_MANAGERs can upload."
)
async def upload_document(
    request: Request,
    project_id: uuid.UUID,
    files: List[UploadFile] = File(..., description="Document file(s) to upload (1-10 files)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> Union[DocumentUploadResponse, BulkUploadResponse]:
    """
    Upload document(s) to project (User Story #06 + Multiple File Support)

    Business Rules:
    - Only PROJECT_MANAGERs can upload
    - Supports 1-10 files per request
    - Max file size: 100 MB per file
    - Allowed types: PDF, Word, Excel, Text, CSV
    - First document triggers project status NEW → IN_PROGRESS
    - Virus scan runs asynchronously (status initially PENDING)
    - All-or-nothing: If any file fails, entire upload rolls back

    Args:
        request: FastAPI request
        project_id: Project ID (from path)
        files: List of uploaded files (1-10)
        db: Database session
        manager: Current user (must be PROJECT_MANAGER)

    Returns:
        DocumentUploadResponse for single file, BulkUploadResponse for multiple files

    Raises:
        400: If file validation fails or file count invalid
        403: If user not PROJECT_MANAGER
        404: If project not found
        500: If upload to Azure Storage fails
    """
    # Validate file count
    if not files or len(files) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files provided"
        )

    if len(files) > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum 10 files allowed per upload"
        )

    # Handle admin bypass (manager is None for admins)
    actual_user = manager.user if manager else current_user

    logger.info(
        "Document upload request",
        extra={
            "project_id": str(project_id),
            "file_count": len(files),
            "filenames": [f.filename for f in files],
            "user_id": str(actual_user.id)
        }
    )

    service = RFPDocumentService()

    # Use bulk upload for multiple files, single upload for one file
    if len(files) == 1:
        # Single file upload (backward compatible)
        result = await service.upload_document(
            db=db,
            file=files[0],
            project_id=project_id,
            current_user=actual_user
        )

        logger.info(
            "Document uploaded successfully",
            extra={
                "document_id": str(result.id),
                "project_id": str(project_id),
                "uploaded_filename": files[0].filename
            }
        )

        return result
    else:
        # Multiple files upload
        result = await service.upload_documents_bulk(
            db=db,
            files=files,
            project_id=project_id,
            current_user=actual_user
        )

        logger.info(
            "Bulk upload completed",
            extra={
                "project_id": str(project_id),
                "files_uploaded": result.total_uploaded,
                "files_attempted": result.total_attempted
            }
        )

        return result


@router.get(
    "/list_documents/{project_id}",
    response_model=List[DocumentListItem],
    summary="List project documents",
    description="Get all documents in project. Any project member can view."
)
async def list_documents(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    member: ProjectMember = Depends(get_current_project_member)
) -> List[DocumentListItem]:
    """
    List all documents in project (User Story #06)

    Business Rules:
    - Any project member can view documents
    - Returns all non-deleted documents
    - Ordered by created_at DESC (newest first)

    Args:
        project_id: Project ID (from path)
        db: Database session
        member: Current user's project membership

    Returns:
        List of DocumentListItem

    Raises:
        403: If user not member of project
        404: If project not found
    """
    # Handle admin bypass (member is None for admins)
    actual_user = member.user if member else current_user

    logger.info(
        "List documents request",
        extra={
            "project_id": str(project_id),
            "user_id": str(actual_user.id)
        }
    )

    service = RFPDocumentService()

    documents = await service.list_project_documents(
        db=db,
        project_id=project_id,
        current_user=actual_user
    )

    logger.info(
        "Documents listed",
        extra={
            "project_id": str(project_id),
            "count": len(documents)
        }
    )

    return documents


@router.get(
    "/get_document/{project_id}/{document_id}",
    response_model=DocumentResponse,
    summary="Get document details",
    description="Get single document with full details. Any project member can view."
)
async def get_document(
    project_id: uuid.UUID,
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    member: ProjectMember = Depends(get_current_project_member)
) -> DocumentResponse:
    """
    Get document details (User Story #06)

    Business Rules:
    - Any project member can view document details
    - Includes virus scan status and result

    Args:
        project_id: Project ID (from path, for RBAC)
        document_id: Document ID
        db: Database session
        member: Current user's project membership

    Returns:
        DocumentResponse with full details

    Raises:
        403: If user not member of project
        404: If document not found
    """
    # Handle admin bypass (member is None for admins)
    actual_user = member.user if member else current_user

    logger.info(
        "Get document request",
        extra={
            "project_id": str(project_id),
            "document_id": str(document_id),
            "user_id": str(actual_user.id)
        }
    )

    service = RFPDocumentService()

    document = await service.get_document(
        db=db,
        document_id=document_id,
        current_user=actual_user
    )

    return document


@router.get(
    "/download_document/{project_id}/{document_id}",
    summary="Download document",
    description="Download document file. Any project member can download CLEAN documents."
)
async def download_document(
    project_id: uuid.UUID,
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    member: ProjectMember = Depends(get_current_project_member)
):
    """
    Download document file (User Story #06)

    Business Rules:
    - Any project member can download
    - Document must have virus_scan_status = CLEAN
    - Returns file as streaming response

    Args:
        project_id: Project ID (from path, for RBAC)
        document_id: Document ID
        db: Database session
        member: Current user's project membership

    Returns:
        StreamingResponse with file content

    Raises:
        403: If user not member or document not CLEAN
        404: If document not found
        500: If download from Azure Storage fails
    """
    # Handle admin bypass (member is None for admins)
    actual_user = member.user if member else current_user

    logger.info(
        "Download document request",
        extra={
            "project_id": str(project_id),
            "document_id": str(document_id),
            "user_id": str(actual_user.id)
        }
    )

    service = RFPDocumentService()

    file_content, filename, content_type = await service.download_document(
        db=db,
        document_id=document_id,
        current_user=actual_user
    )

    logger.info(
        "Document downloaded",
        extra={
            "document_id": str(document_id),
            "downloaded_filename": filename,
            "size_bytes": len(file_content)
        }
    )

    # Return as streaming response
    return StreamingResponse(
        BytesIO(file_content),
        media_type=content_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )


@router.delete(
    "/delete_document/{project_id}/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete document",
    description="Delete document from project. Only PROJECT_MANAGERs can delete."
)
async def delete_document(
    project_id: uuid.UUID,
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> None:
    """
    Delete document (User Story #06)

    Business Rules:
    - Only PROJECT_MANAGERs can delete
    - Soft delete in database
    - Hard delete from Azure Storage
    - Cannot delete if project is COMPLETED

    Args:
        project_id: Project ID (from path, for RBAC)
        document_id: Document ID
        db: Database session
        manager: Current user (must be PROJECT_MANAGER)

    Raises:
        403: If user not PROJECT_MANAGER
        404: If document not found
    """
    # Handle admin bypass (manager is None for admins)
    actual_user = manager.user if manager else current_user

    logger.info(
        "Delete document request",
        extra={
            "project_id": str(project_id),
            "document_id": str(document_id),
            "user_id": str(actual_user.id)
        }
    )

    service = RFPDocumentService()

    await service.delete_document(
        db=db,
        document_id=document_id,
        current_user=actual_user
    )

    logger.info(
        "Document deleted",
        extra={
            "document_id": str(document_id),
            "project_id": str(project_id)
        }
    )

    return None


# ============================================================================
# Extraction Endpoints (Project Level)
# ============================================================================

@router.get(
    "/get_extraction/{project_id}",
    response_model=ExtractionResponse,
    summary="Get extraction results for project",
    description="Get extracted criteria (eligibility, evaluation, score) from all project documents."
)
async def get_extraction(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    member: ProjectMember = Depends(get_current_project_member)
) -> ExtractionResponse:
    """
    Get extraction results for a project

    Returns the combined extraction from all documents in the project.

    Args:
        project_id: Project ID
        db: Database session
        member: Current user's project membership

    Returns:
        ExtractionResponse with extraction results as JSON
    """
    logger.info(
        "Get extraction request",
        extra={"project_id": str(project_id)}
    )

    repo = RFPExtractionRepository()
    extraction = await repo.get_extraction_by_project_id(db, project_id)

    if not extraction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No extraction found for this project. Upload documents to trigger extraction."
        )

    # Parse extracted_data JSON
    extracted_data = {}
    if extraction.extracted_data:
        try:
            extracted_data = json.loads(extraction.extracted_data)
        except json.JSONDecodeError:
            extracted_data = {}

    return ExtractionResponse(
        id=extraction.id,
        project_id=extraction.project_id,
        extracted_data=extracted_data,
        extraction_status=extraction.extraction_status,
        extraction_error=extraction.extraction_error,
        extracted_at=extraction.extracted_at,
        created_at=extraction.created_at,
        updated_at=extraction.updated_at
    )
