"""
Vendor Proposal Service

Purpose:
    Business logic for vendor proposal management (User Story #07)

    Implements:
    - Proposal upload with virus scanning (auto-approved MVP)
    - Proposal listing and retrieval
    - File validation (max 10MB, specific file types)
    - SharePoint URL storage

AI Context:
    Service layer sits between API endpoints and repository layer.
    Contains all business rules from User Story #07.
    Virus scanning is placeholder (auto-approved as CLEAN).

Usage:
    from app.services.vendor_proposal import VendorProposalService

    service = VendorProposalService()
    proposal = await service.upload_proposal(db, file, vendor_id, current_user)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import UploadFile
from typing import List, Optional
import logging
import uuid
import mimetypes
from datetime import datetime

from app.db.repositories.vendor_proposal import VendorProposalRepository
from app.db.repositories.vendor import VendorRepository
from app.db.repositories.project import ProjectRepository
from app.db.repositories.tag import TagRepository
from app.services.azure_storage import AzureStorageService
from app.core.config import settings
from app.models.user import User
from app.models.rfp_document import VirusScanStatus
from app.models.enums import TagStatus
from app.schemas.vendor_proposal import (
    ProposalUploadResponse,
    ProposalResponse,
    ProposalListItem,
    ProposalListResponse,
    BulkProposalUploadResponse,
    UploadError,
    UserBasicInfo,
    VendorBasicInfo
)
from app.schemas.rfp_document import FileValidationResult
from app.core.exceptions import (
    NotFoundException,
    ForbiddenException,
    BadRequestException,
    StorageUploadError,
    StorageDownloadError,
    StorageDeleteError
)

logger = logging.getLogger("rfp_tool.service.vendor_proposal")


class VendorProposalService:
    """
    Service for vendor proposal business logic (User Story #07)

    Methods:
    - upload_proposal: Upload single proposal file
    - upload_proposals_bulk: Upload multiple proposal files
    - list_vendor_proposals: Get all proposals for a vendor
    - list_project_proposals: Get all proposals for a project
    - get_proposal: Get single proposal details
    - validate_file: Validate file before upload
    """

    # File validation constants (User Story #07)
    MAX_FILE_SIZE_MB = 10
    MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
    ALLOWED_CONTENT_TYPES = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/plain",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ]

    def __init__(self):
        self.proposal_repo = VendorProposalRepository()
        self.vendor_repo = VendorRepository()
        self.project_repo = ProjectRepository()
        self.tag_repo = TagRepository()

        # Container name from settings (shared storage account)
        self.container_name = settings.AZURE_STORAGE_CONTAINER_PROPOSALS

        # Use Azure Storage for all environments
        self.storage_service = AzureStorageService()

    async def _process_tags(
        self,
        db: AsyncSession,
        tag_ids: Optional[List[uuid.UUID]],
        new_tag_names: Optional[List[str]],
        current_user: User
    ) -> List:
        """
        Process tags for proposal upload (Tag Integration)

        Handles:
        - Validating existing tag IDs
        - Auto-creating new tags (Project Manager can create on-the-fly)
        - Ensuring all tags are ACTIVE

        Args:
            db: Database session
            tag_ids: List of existing tag IDs to link
            new_tag_names: List of new tag names to create
            current_user: User uploading (for creating new tags)

        Returns:
            List of Tag objects to link to proposal

        Raises:
            BadRequestException: If tag validation fails
        """
        tags_to_link = []

        # Process existing tag IDs
        if tag_ids:
            for tag_id in tag_ids:
                tag = await self.tag_repo.get_by_id(db, tag_id)
                if not tag:
                    raise BadRequestException(f"Tag with ID {tag_id} not found")
                
                # Only allow linking ACTIVE tags
                if tag.status != TagStatus.ACTIVE.value:
                    raise BadRequestException(f"Tag '{tag.name}' is inactive and cannot be linked to new proposals")
                
                tags_to_link.append(tag)

        # Auto-create new tags (Project Manager can create during upload)
        if new_tag_names:
            for tag_name in new_tag_names:
                tag_name = tag_name.strip()
                if not tag_name:
                    continue

                # Check if tag already exists (case-insensitive)
                existing_tag = await self.tag_repo.get_by_name(db, tag_name)
                if existing_tag:
                    # Use existing tag if ACTIVE
                    if existing_tag.status == TagStatus.ACTIVE.value:
                        tags_to_link.append(existing_tag)
                    else:
                        raise BadRequestException(f"Tag '{tag_name}' exists but is inactive")
                else:
                    # Create new tag (auto-created by Project Manager)
                    new_tag = await self.tag_repo.create(db, {
                        "name": tag_name,
                        "status": TagStatus.ACTIVE.value,
                        "created_by_user_id": current_user.id
                    })
                    tags_to_link.append(new_tag)
                    logger.info(
                        f"Auto-created tag during proposal upload",
                        extra={
                            "tag_id": str(new_tag.id),
                            "tag_name": tag_name,
                            "created_by": str(current_user.id)
                        }
                    )

        return tags_to_link

    async def upload_proposal(
        self,
        db: AsyncSession,
        file: UploadFile,
        vendor_id: uuid.UUID,
        current_user: User,
        sharepoint_url: Optional[str] = None,
        tag_ids: Optional[List[uuid.UUID]] = None,
        new_tag_names: Optional[List[str]] = None
    ) -> ProposalUploadResponse:
        """
        Upload proposal document to vendor (User Story #07 + Tag Integration)

        Business Rules:
        - Only RFP_MANAGERs can upload
        - File must pass validation (size <= 10MB, allowed types)
        - Upload to Azure Blob Storage with retry
        - Create database record with CLEAN scan status (auto-approved MVP)
        - Store SharePoint URL if provided
        - Link tags (existing or auto-created) to proposal

        Args:
            db: Database session
            file: Uploaded file
            vendor_id: Vendor ID
            current_user: User uploading file
            sharepoint_url: Optional SharePoint URL
            tag_ids: Optional list of existing tag IDs to link
            new_tag_names: Optional list of new tag names to create and link

        Returns:
            ProposalUploadResponse with upload details and tags

        Raises:
            NotFoundException: If vendor not found
            ForbiddenException: If project is completed
            BadRequestException: If file validation fails or tag validation fails
            StorageUploadError: If upload to Azure fails
        """
        try:
            # Verify vendor exists
            vendor = await self.vendor_repo.get_vendor_by_id(db, vendor_id)
            if not vendor:
                raise NotFoundException("Vendor not found")

            # Verify project exists and is editable
            project = await self.project_repo.get_project_by_id(db, vendor.project_id)
            if not project:
                raise NotFoundException("Project not found")

            if not project.is_editable:
                raise ForbiddenException("Cannot upload proposals to completed projects")

            # Process tags (validate existing, create new)
            tags = await self._process_tags(db, tag_ids, new_tag_names, current_user)

            # Validate file
            file_content = await file.read()
            validation = await self.validate_file(file, file_content)

            if not validation.is_valid:
                raise BadRequestException(validation.error_message)

            logger.info(
                "Uploading proposal",
                extra={
                    "vendor_id": str(vendor_id),
                    "project_id": str(vendor.project_id),
                    "uploaded_filename": file.filename,
                    "file_size_bytes": validation.file_size_bytes
                }
            )

            # Upload to storage
            try:
                blob_url, stored_filename = await self.storage_service.upload_file(
                    file_data=file_content,
                    original_filename=file.filename,
                    content_type=validation.content_type,
                    project_id=vendor.project_id,
                    container_name=self.container_name,
                    vendor_id=vendor_id
                )
            except Exception as storage_error:
                logger.error(
                    "Failed to upload to storage",
                    extra={
                        "error": str(storage_error),
                        "vendor_id": str(vendor_id),
                        "uploaded_filename": file.filename
                    },
                    exc_info=True
                )
                raise StorageUploadError(f"Failed to upload file to storage: {str(storage_error)}")

            # Create database record
            try:
                proposal = await self.proposal_repo.create_proposal(
                    db=db,
                    vendor_id=vendor_id,
                    project_id=vendor.project_id,
                    original_filename=file.filename,
                    stored_filename=stored_filename,
                    file_size_bytes=validation.file_size_bytes,
                    content_type=validation.content_type,
                    azure_blob_url=blob_url,
                    azure_container_name=self.container_name,
                    sharepoint_url=sharepoint_url,
                    uploaded_by_user_id=current_user.id
                )

                # Link tags to proposal
                if tags:
                    proposal.tags = tags
                    await db.commit()
                    await db.refresh(proposal)

            except Exception as db_error:
                # Rollback storage upload if database fails
                try:
                    await self.storage_service.delete_file(
                        filename=stored_filename,
                        container_name=self.container_name
                    )
                except Exception as delete_error:
                    logger.error(
                        "Failed to cleanup storage after database error",
                        extra={"error": str(delete_error)},
                        exc_info=True
                    )
                raise db_error

            # Import TagResponse for response serialization
            from app.schemas.tag import TagResponse

            # Build response with tags
            response = ProposalUploadResponse(
                id=proposal.id,
                vendor_id=proposal.vendor_id,
                project_id=proposal.project_id,
                original_filename=proposal.original_filename,
                file_size_bytes=proposal.file_size_bytes,
                file_size_mb=proposal.file_size_mb,
                content_type=proposal.content_type,
                sharepoint_url=proposal.sharepoint_url,
                tags=[TagResponse.model_validate(tag) for tag in proposal.tags],
                virus_scan_status=VirusScanStatus.CLEAN,
                uploaded_at=proposal.created_at,
                message="Proposal uploaded successfully"
            )

            logger.info(
                "Proposal uploaded successfully",
                extra={
                    "proposal_id": str(proposal.id),
                    "vendor_id": str(vendor_id),
                    "uploaded_filename": file.filename,
                    "tags_count": len(proposal.tags)
                }
            )

            return response

        except (NotFoundException, ForbiddenException, BadRequestException, StorageUploadError):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error uploading proposal",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id),
                    "uploaded_filename": file.filename if file else None
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to upload proposal: {str(e)}")

    async def validate_file(
        self,
        file: UploadFile,
        file_content: bytes
    ) -> FileValidationResult:
        """
        Validate uploaded file (User Story #07)

        Validation Rules:
        - File size must be <= 10 MB
        - Content type must be in allowed list (PDF, DOC, DOCX, XLS, XLSX, TXT, PPT, PPTX)
        - Filename must not be empty

        Args:
            file: Uploaded file
            file_content: File content as bytes

        Returns:
            FileValidationResult with validation status
        """
        # Check filename
        if not file.filename or file.filename.strip() == "":
            return FileValidationResult(
                is_valid=False,
                error_message="Filename cannot be empty",
                file_size_bytes=len(file_content),
                content_type=file.content_type or "unknown"
            )

        # Check file size
        file_size = len(file_content)
        if file_size == 0:
            return FileValidationResult(
                is_valid=False,
                error_message="File is empty",
                file_size_bytes=0,
                content_type=file.content_type or "unknown"
            )

        if file_size > self.MAX_FILE_SIZE_BYTES:
            return FileValidationResult(
                is_valid=False,
                error_message=f"File size ({file_size / 1024 / 1024:.2f} MB) exceeds maximum allowed ({self.MAX_FILE_SIZE_MB} MB)",
                file_size_bytes=file_size,
                content_type=file.content_type or "unknown"
            )

        # Detect content type
        content_type = file.content_type
        if not content_type:
            # Try to guess from filename
            guessed_type, _ = mimetypes.guess_type(file.filename)
            content_type = guessed_type or "application/octet-stream"

        # Check content type
        if content_type not in self.ALLOWED_CONTENT_TYPES:
            return FileValidationResult(
                is_valid=False,
                error_message=f"File type '{content_type}' not allowed. Allowed types: PDF, Word, Excel, Text, PowerPoint",
                file_size_bytes=file_size,
                content_type=content_type
            )

        return FileValidationResult(
            is_valid=True,
            error_message=None,
            file_size_bytes=file_size,
            content_type=content_type
        )

    async def list_vendor_proposals(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        current_user: User
    ) -> ProposalListResponse:
        """
        List all proposals for a vendor

        Args:
            db: Database session
            vendor_id: Vendor ID
            current_user: Current user

        Returns:
            ProposalListResponse with list of proposals

        Raises:
            NotFoundException: If vendor not found
        """
        try:
            # Verify vendor exists
            vendor = await self.vendor_repo.get_vendor_by_id(db, vendor_id)
            if not vendor:
                raise NotFoundException("Vendor not found")

            proposals = await self.proposal_repo.get_vendor_proposals(
                db=db,
                vendor_id=vendor_id
            )

            proposal_list = []
            for proposal in proposals:
                proposal_item = ProposalListItem(
                    id=proposal.id,
                    vendor_name=vendor.vendor_name,
                    original_filename=proposal.original_filename,
                    file_size_mb=proposal.file_size_mb,
                    content_type=proposal.content_type,
                    virus_scan_status=VirusScanStatus(proposal.virus_scan_status),
                    sharepoint_url=proposal.sharepoint_url,
                    uploaded_by_name=f"{proposal.uploaded_by.first_name} {proposal.uploaded_by.last_name}",
                    is_downloadable=proposal.is_downloadable,
                    created_at=proposal.created_at
                )
                proposal_list.append(proposal_item)

            return ProposalListResponse(
                proposals=proposal_list,
                total_count=len(proposal_list)
            )

        except NotFoundException:
            raise
        except Exception as e:
            logger.error(
                "Error listing vendor proposals",
                extra={"error": str(e), "vendor_id": str(vendor_id)},
                exc_info=True
            )
            raise BadRequestException(f"Failed to list proposals: {str(e)}")

    async def upload_proposals_bulk(
        self,
        db: AsyncSession,
        files: List[UploadFile],
        vendor_id: uuid.UUID,
        current_user: User,
        sharepoint_url: Optional[str] = None
    ) -> BulkProposalUploadResponse:
        """
        Upload multiple proposal documents for vendor (User Story #07)

        Business Rules:
        - Only RFP_MANAGERs can upload proposals
        - Supports 1-10 files per request
        - All files validated before any uploads (fail fast)
        - All-or-nothing transaction: If any file fails, rollback all
        - Sequential upload (memory efficient)
        - Cannot upload to completed projects

        Args:
            db: Database session
            files: List of uploaded files (1-10)
            vendor_id: Vendor ID
            current_user: User uploading files
            sharepoint_url: Optional SharePoint URL (applied to all files)

        Returns:
            BulkProposalUploadResponse with upload details

        Raises:
            BadRequestException: If validation fails or file count invalid
            NotFoundException: If vendor or project not found
            ForbiddenException: If project is completed
            StorageUploadError: If upload to storage fails
        """
        try:
            # Validate file count
            if not files or len(files) == 0:
                raise BadRequestException("No files provided")

            if len(files) > 10:
                raise BadRequestException("Maximum 10 files allowed per upload")

            # Verify vendor exists
            vendor = await self.vendor_repo.get_vendor_by_id(db, vendor_id)
            if not vendor:
                raise NotFoundException("Vendor not found")

            # Verify project exists and is editable
            project = await self.project_repo.get_project_by_id(db, vendor.project_id)
            if not project:
                raise NotFoundException("Project not found")

            if not project.is_editable:
                raise ForbiddenException("Cannot upload proposals to completed projects")

            logger.info(
                "Starting bulk proposal upload",
                extra={
                    "vendor_id": str(vendor_id),
                    "project_id": str(vendor.project_id),
                    "file_count": len(files),
                    "user_id": str(current_user.id)
                }
            )

            # Step 1: Validate ALL files before uploading ANY
            validated_files = []
            for file in files:
                file_content = await file.read()
                validation = await self.validate_file(file, file_content)

                if not validation.is_valid:
                    raise BadRequestException(
                        f"File '{file.filename}' validation failed: {validation.error_message}"
                    )

                validated_files.append({
                    "file": file,
                    "content": file_content,
                    "validation": validation
                })

            logger.info(
                "All files validated successfully",
                extra={
                    "vendor_id": str(vendor_id),
                    "file_count": len(validated_files)
                }
            )

            # Step 2: Upload files sequentially
            uploaded_proposals = []
            uploaded_blobs = []  # Track for cleanup on failure

            try:
                for file_data in validated_files:
                    file = file_data["file"]
                    file_content = file_data["content"]
                    validation = file_data["validation"]

                    logger.info(
                        "Uploading file to storage",
                        extra={
                            "uploaded_filename": file.filename,
                            "file_size_bytes": validation.file_size_bytes
                        }
                    )

                    # Upload to storage
                    try:
                        blob_url, stored_filename = await self.storage_service.upload_file(
                            file_data=file_content,
                            original_filename=file.filename,
                            content_type=validation.content_type,
                            project_id=vendor.project_id,
                            container_name=self.container_name,
                            vendor_id=vendor_id
                        )
                        uploaded_blobs.append(stored_filename)
                    except Exception as storage_error:
                        logger.error(
                            "Storage upload failed during bulk upload",
                            extra={
                                "error": str(storage_error),
                                "uploaded_filename": file.filename
                            },
                            exc_info=True
                        )
                        # Cleanup already uploaded blobs
                        for blob_name in uploaded_blobs:
                            try:
                                await self.storage_service.delete_file(
                                    filename=blob_name,
                                    container_name=self.container_name
                                )
                            except Exception as cleanup_error:
                                logger.error(
                                    "Failed to cleanup blob after upload failure",
                                    extra={"blob_name": blob_name, "error": str(cleanup_error)}
                                )
                        raise StorageUploadError(f"Failed to upload file to storage: {str(storage_error)}")

                    # Create database record
                    proposal = await self.proposal_repo.create_proposal(
                        db=db,
                        vendor_id=vendor_id,
                        project_id=vendor.project_id,
                        original_filename=file.filename,
                        stored_filename=stored_filename,
                        file_size_bytes=validation.file_size_bytes,
                        content_type=validation.content_type,
                        azure_blob_url=blob_url,
                        azure_container_name=self.container_name,
                        sharepoint_url=sharepoint_url,
                        uploaded_by_user_id=current_user.id
                    )

                    # Add to response list
                    upload_response = ProposalUploadResponse(
                        id=proposal.id,
                        vendor_id=proposal.vendor_id,
                        project_id=proposal.project_id,
                        original_filename=proposal.original_filename,
                        file_size_bytes=proposal.file_size_bytes,
                        file_size_mb=proposal.file_size_mb,
                        content_type=proposal.content_type,
                        sharepoint_url=proposal.sharepoint_url,
                        virus_scan_status=VirusScanStatus.CLEAN,
                        uploaded_at=proposal.created_at,
                        message="Proposal uploaded successfully"
                    )
                    uploaded_proposals.append(upload_response)

                logger.info(
                    "Bulk proposal upload completed successfully",
                    extra={
                        "vendor_id": str(vendor_id),
                        "uploaded_count": len(uploaded_proposals)
                    }
                )

                return BulkProposalUploadResponse(
                    successful_uploads=uploaded_proposals,
                    failed_uploads=[],
                    total_attempted=len(files),
                    total_uploaded=len(uploaded_proposals),
                    message=f"Successfully uploaded {len(uploaded_proposals)} proposals"
                )

            except Exception as e:
                # Rollback database transaction
                await db.rollback()

                # Cleanup any uploaded blobs
                for blob_name in uploaded_blobs:
                    try:
                        await self.storage_service.delete_file(
                            filename=blob_name,
                            container_name=self.container_name
                        )
                        logger.info(
                            "Cleaned up blob after transaction failure",
                            extra={"blob_name": blob_name}
                        )
                    except Exception as cleanup_error:
                        logger.error(
                            "Failed to cleanup blob after transaction failure",
                            extra={"blob_name": blob_name, "error": str(cleanup_error)},
                            exc_info=True
                        )

                raise

        except (NotFoundException, ForbiddenException, BadRequestException, StorageUploadError):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error in bulk proposal upload",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id),
                    "file_count": len(files)
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to upload proposals: {str(e)}")
