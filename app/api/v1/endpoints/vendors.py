"""
Vendor API Endpoints

Purpose:
    Action-based API endpoints for vendor and proposal management (User Story #07)

    Implements:
    - POST /add_vendor/{project_id} - Add vendor (PROJECT_MANAGER only)
    - GET /list_vendors/{project_id} - List vendors (Any member)
    - GET /get_vendor/{vendor_id} - Get vendor details (Any member)
    - POST /upload_proposal/{project_id}/{vendor_id} - Upload proposal (PROJECT_MANAGER only)
    - GET /list_vendor_proposals/{vendor_id} - List proposals for vendor (Any member)

AI Context:
    Implements User Story #07 with RBAC.
    Uses action-based naming convention with flat structure.
    Supports SharePoint URL via Form field.

Usage:
    Router is registered in app/api/v1/__init__.py as /api/v1
"""

from fastapi import APIRouter, Depends, File, UploadFile, Form, status, Request, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List, Union
import uuid
import logging

from app.db.base import get_db
from app.core.dependencies import (
    get_current_active_user,
    get_current_project_member,
    get_current_project_manager
)
from app.models.user import User
from app.models.project_member import ProjectMember
from app.services.vendor import VendorService
from app.services.vendor_proposal import VendorProposalService
from app.schemas.vendor import (
    VendorCreate,
    VendorResponse,
    VendorListResponse
)
from app.schemas.vendor_proposal import (
    ProposalUploadResponse,
    ProposalListResponse,
    BulkProposalUploadResponse
)

logger = logging.getLogger("rfp_tool.api.vendors")

router = APIRouter()


@router.post(
    "/add_vendor/{project_id}",
    response_model=VendorResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add vendor to project",
    description="Add new vendor to project. Only PROJECT_MANAGERs can add vendors."
)
async def add_vendor(
    request: Request,
    project_id: uuid.UUID,
    vendor_data: VendorCreate,
    db: AsyncSession = Depends(get_db),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> VendorResponse:
    """
    Add vendor to project (User Story #07)

    Business Rules:
    - Only PROJECT_MANAGERs can add vendors
    - Vendor name must be unique per project (3-255 characters)
    - Cannot add vendors to completed projects
    - Optional contact information and notes

    Args:
        request: FastAPI request
        project_id: Project ID (from path)
        vendor_data: Vendor creation data
        db: Database session
        manager: Current user (must be PROJECT_MANAGER)

    Returns:
        VendorResponse with created vendor details

    Raises:
        400: If vendor name already exists or validation fails
        403: If user not PROJECT_MANAGER or project is completed
        404: If project not found
    """
    logger.info(
        "API: Add vendor",
        extra={
            "project_id": str(project_id),
            "vendor_name": vendor_data.vendor_name,
            "user_id": str(manager.user.id)
        }
    )

    service = VendorService()
    return await service.add_vendor(
        db=db,
        project_id=project_id,
        vendor_data=vendor_data,
        current_user=manager.user
    )


@router.get(
    "/list_vendors/{project_id}",
    response_model=VendorListResponse,
    status_code=status.HTTP_200_OK,
    summary="List vendors for project",
    description="Get all vendors in project. Any project member can view."
)
async def list_vendors(
    request: Request,
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    member: ProjectMember = Depends(get_current_project_member)
) -> VendorListResponse:
    """
    List all vendors for project (User Story #07)

    Business Rules:
    - Any project member can view vendors
    - Vendors ordered by created_at DESC (newest first)
    - Includes proposal count for each vendor
    - Soft-deleted vendors excluded

    Args:
        request: FastAPI request
        project_id: Project ID (from path)
        db: Database session
        member: Current user (must be project member)

    Returns:
        VendorListResponse with list of vendors

    Raises:
        403: If user not project member
        404: If project not found
    """
    logger.info(
        "API: List vendors",
        extra={
            "project_id": str(project_id),
            "user_id": str(member.user.id)
        }
    )

    service = VendorService()
    return await service.list_vendors(
        db=db,
        project_id=project_id,
        current_user=member.user
    )


@router.get(
    "/get_vendor/{vendor_id}",
    response_model=VendorResponse,
    status_code=status.HTTP_200_OK,
    summary="Get vendor details",
    description="Get vendor details. Any project member can view."
)
async def get_vendor(
    request: Request,
    vendor_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> VendorResponse:
    """
    Get vendor details (User Story #07)

    Business Rules:
    - Any project member can view vendor details
    - Includes proposal count
    - Soft-deleted vendors excluded

    Args:
        request: FastAPI request
        vendor_id: Vendor ID (from path)
        db: Database session
        current_user: Current user

    Returns:
        VendorResponse with vendor details

    Raises:
        404: If vendor not found
    """
    logger.info(
        "API: Get vendor",
        extra={
            "vendor_id": str(vendor_id),
            "user_id": str(current_user.id)
        }
    )

    service = VendorService()
    return await service.get_vendor(
        db=db,
        vendor_id=vendor_id,
        current_user=current_user
    )


@router.post(
    "/upload_proposal/{project_id}/{vendor_id}",
    response_model=Union[ProposalUploadResponse, BulkProposalUploadResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload proposal(s) for vendor",
    description="Upload proposal document(s) for vendor. Supports 1-10 files per request. Only PROJECT_MANAGERs can upload. Supports SharePoint URL and Tags via Form fields."
)
async def upload_proposal(
    request: Request,
    project_id: uuid.UUID,
    vendor_id: uuid.UUID,
    files: List[UploadFile] = File(..., description="Proposal file(s) to upload (1-10 files)"),
    sharepoint_url: Optional[str] = Form(None, description="Optional SharePoint URL for reference"),
    tag_ids: Optional[str] = Form(None, description="Comma-separated list of existing tag IDs"),
    new_tag_names: Optional[str] = Form(None, description="Comma-separated list of new tag names to create"),
    db: AsyncSession = Depends(get_db),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> Union[ProposalUploadResponse, BulkProposalUploadResponse]:
    """
    Upload proposal document(s) for vendor (User Story #07 + Tag Integration)

    Business Rules:
    - Only PROJECT_MANAGERs can upload proposals
    - Supports 1-10 files per request
    - Max file size: 10 MB per file
    - Allowed types: PDF, DOC, DOCX, XLS, XLSX, TXT, PPT, PPTX
    - Virus scan auto-approved as CLEAN (MVP placeholder)
    - Cannot upload to completed projects
    - SharePoint URL stored as metadata (applied to all files)
    - Tags can be existing (tag_ids) or new (new_tag_names)
    - Project Managers can auto-create tags during upload
    - Tags applied to all files in the upload (applied to all files)
    - All-or-nothing: If any file fails, entire upload rolls back

    Args:
        request: FastAPI request
        project_id: Project ID (from path)
        vendor_id: Vendor ID (from path)
        files: List of uploaded proposal files (1-10)
        sharepoint_url: Optional SharePoint URL (from form, applied to all files)
        tag_ids: Comma-separated list of existing tag IDs (from form, applied to all files)
        new_tag_names: Comma-separated list of new tag names (from form, applied to all files)
        db: Database session
        manager: Current user (must be PROJECT_MANAGER)

    Returns:
        ProposalUploadResponse for single file, BulkProposalUploadResponse for multiple files

    Raises:
        400: If file validation fails or file count invalid or tag validation fails
        403: If user not PROJECT_MANAGER or project is completed
        404: If vendor or project not found
        500: If upload to Azure Storage fails
    """
    # Validate file count
    if not files or len(files) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files provided"
        )

    # Parse tag_ids from comma-separated string
    parsed_tag_ids = None
    if tag_ids:
        try:
            parsed_tag_ids = [uuid.UUID(tag_id.strip()) for tag_id in tag_ids.split(",") if tag_id.strip()]
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid tag ID format: {str(e)}"
            )

    # Parse new_tag_names from comma-separated string
    parsed_new_tag_names = None
    if new_tag_names:
        parsed_new_tag_names = [name.strip() for name in new_tag_names.split(",") if name.strip()]

    logger.info(
        "API: Upload proposal(s)",
        extra={
            "project_id": str(project_id),
            "vendor_id": str(vendor_id),
            "file_count": len(files),
            "sharepoint_url": sharepoint_url,
            "tag_ids_count": len(parsed_tag_ids) if parsed_tag_ids else 0,
            "new_tags_count": len(parsed_new_tag_names) if parsed_new_tag_names else 0,
            "user_id": str(manager.user.id)
        }
    )

    service = VendorProposalService()

    # Single file upload
    if len(files) == 1:
        return await service.upload_proposal(
            db=db,
            file=files[0],
            vendor_id=vendor_id,
            current_user=manager.user,
            sharepoint_url=sharepoint_url,
            tag_ids=parsed_tag_ids,
            new_tag_names=parsed_new_tag_names
        )

    # Multiple file upload
    else:
        return await service.upload_proposals_bulk(
            db=db,
            files=files,
            vendor_id=vendor_id,
            current_user=manager.user,
            sharepoint_url=sharepoint_url,
            tag_ids=parsed_tag_ids,
            new_tag_names=parsed_new_tag_names
        )


@router.get(
    "/list_vendor_proposals/{vendor_id}",
    response_model=ProposalListResponse,
    status_code=status.HTTP_200_OK,
    summary="List proposals for vendor",
    description="Get all proposals for a vendor. Any project member can view."
)
async def list_vendor_proposals(
    request: Request,
    vendor_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ProposalListResponse:
    """
    List all proposals for vendor (User Story #07)

    Business Rules:
    - Any project member can view proposals
    - Proposals ordered by created_at DESC (newest first)
    - Includes SharePoint URLs if provided
    - Soft-deleted proposals excluded
    - All proposals are downloadable (auto-approved as CLEAN)

    Args:
        request: FastAPI request
        vendor_id: Vendor ID (from path)
        db: Database session
        current_user: Current user

    Returns:
        ProposalListResponse with list of proposals

    Raises:
        404: If vendor not found
    """
    logger.info(
        "API: List vendor proposals",
        extra={
            "vendor_id": str(vendor_id),
            "user_id": str(current_user.id)
        }
    )

    service = VendorProposalService()
    return await service.list_vendor_proposals(
        db=db,
        vendor_id=vendor_id,
        current_user=current_user
    )
