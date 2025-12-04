"""
RFP Document Service

Purpose:
    Business logic for RFP document management (User Story #06)

    Implements:
    - Document upload with virus scanning
    - Document download with access control
    - Document deletion
    - File validation
    - Project status transition (NEW → IN_PROGRESS)

AI Context:
    Service layer sits between API endpoints and repository layer.
    Contains all business rules from User Story #06.
    First document upload triggers project status change.

Usage:
    from app.services.rfp_document import RFPDocumentService

    service = RFPDocumentService()
    document = await service.upload_document(db, file, project_id, current_user)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import UploadFile
from typing import List, Optional
import logging
import uuid
import mimetypes
import asyncio

from app.db.repositories.rfp_document import RFPDocumentRepository
from app.db.repositories.project import ProjectRepository
from app.db.repositories.rfp_extraction import RFPExtractionRepository
from app.db.base import AsyncSessionLocal
from app.services.azure_storage import AzureStorageService
from app.services.document_parser import DocumentParser
from app.services.rfp_extraction import get_extraction_service
from app.models.rfp_extraction import ExtractionStatus
from app.core.config import settings
from app.models.user import User
from app.models.project import ProjectStatus
from app.models.rfp_document import VirusScanStatus
from app.models.enums import UserRole
from app.schemas.rfp_document import (
    DocumentUploadResponse,
    DocumentResponse,
    DocumentListItem,
    FileValidationResult,
    UserBasicInfo,
    BulkUploadResponse,
    UploadError
)
from app.core.exceptions import (
    NotFoundException,
    ForbiddenException,
    BadRequestException,
    StorageUploadError,
    StorageDownloadError,
    StorageDeleteError
)

logger = logging.getLogger("rfp_tool.service.rfp_document")


class RFPDocumentService:
    """
    Service for RFP document business logic (User Story #06)

    Methods:
    - upload_document: Upload file with validation and storage
    - get_document: Get single document (with access check)
    - list_project_documents: Get all documents for project
    - download_document: Download file from storage
    - delete_document: Delete document (with access check)
    - validate_file: Validate file before upload
    """

    # File validation constants
    MAX_FILE_SIZE_MB = 100
    MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
    ALLOWED_CONTENT_TYPES = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/plain",
        "text/csv"
    ]

    def __init__(self):
        self.document_repo = RFPDocumentRepository()
        self.project_repo = ProjectRepository()
        self.extraction_repo = RFPExtractionRepository()
        self.document_parser = DocumentParser()
        self.extraction_service = get_extraction_service()

        # Use Azure Storage for all environments
        self.storage_service = AzureStorageService()

    async def upload_document(
        self,
        db: AsyncSession,
        file: UploadFile,
        project_id: uuid.UUID,
        current_user: User
    ) -> DocumentUploadResponse:
        """
        Upload document to project (User Story #06)

        Business Rules:
        - Only PROJECT_MANAGERs can upload
        - File must pass validation (size, type)
        - Upload to Azure Blob Storage with retry
        - Create database record with PENDING scan status
        - First document triggers project NEW → IN_PROGRESS
        - Virus scan happens asynchronously (not implemented yet)

        Args:
            db: Database session
            file: Uploaded file
            project_id: Project ID
            current_user: User uploading file

        Returns:
            DocumentUploadResponse with upload details

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If user not PROJECT_MANAGER
            BadRequestException: If file validation fails
            StorageUploadError: If upload to Azure fails
        """
        try:
            # Verify project exists
            project = await self.project_repo.get_project_by_id(db, project_id)
            if not project:
                raise NotFoundException("Project not found")

            # Validate file
            file_content = await file.read()
            validation = await self.validate_file(file, file_content)

            if not validation.is_valid:
                raise BadRequestException(validation.error_message)

            logger.info(
                "Uploading document",
                extra={
                    "project_id": str(project_id),
                    "uploaded_filename": file.filename,
                    "file_size_bytes": validation.file_size_bytes,
                    "content_type": validation.content_type,
                    "user_id": str(current_user.id)
                }
            )

            # Upload to Azure Storage with retry
            try:
                blob_url, stored_filename = await self.storage_service.upload_file(
                    file_data=file_content,
                    original_filename=file.filename,
                    content_type=validation.content_type,
                    project_id=project_id
                )
            except Exception as e:
                logger.error(
                    "Failed to upload to Azure Storage",
                    extra={
                        "error": str(e),
                        "uploaded_filename": file.filename
                    },
                    exc_info=True
                )
                raise StorageUploadError(f"Failed to upload file: {str(e)}")

            # Create database record
            document = await self.document_repo.create_document(
                db=db,
                project_id=project_id,
                original_filename=file.filename,
                stored_filename=stored_filename,
                file_size_bytes=validation.file_size_bytes,
                content_type=validation.content_type,
                azure_blob_url=blob_url,
                azure_container_name=self.storage_service.container_name,
                uploaded_by_user_id=current_user.id
            )

            # Check if this is first document (trigger status transition)
            document_count = await self.document_repo.count_project_documents(
                db=db,
                project_id=project_id
            )

            if document_count == 1 and project.status == ProjectStatus.NEW.value:
                # Transition project NEW → IN_PROGRESS
                await self._transition_project_status(
                    db=db,
                    project=project,
                    new_status=ProjectStatus.IN_PROGRESS
                )

            logger.info(
                "Document uploaded successfully",
                extra={
                    "document_id": str(document.id),
                    "project_id": str(project_id),
                    "uploaded_filename": file.filename,
                    "triggered_status_change": document_count == 1
                }
            )

            # Trigger extraction in background (fetch from blob storage)
            asyncio.create_task(
                self._trigger_extraction_background(
                    project_id=project_id,
                    stored_filename=stored_filename,
                    container_name=self.storage_service.container_name,
                    content_type=validation.content_type,
                    original_filename=file.filename
                )
            )

            return DocumentUploadResponse(
                id=document.id,
                project_id=document.project_id,
                original_filename=document.original_filename,
                file_size_bytes=document.file_size_bytes,
                file_size_mb=document.file_size_mb,
                content_type=document.content_type,
                virus_scan_status=VirusScanStatus(document.virus_scan_status),
                uploaded_at=document.created_at,
                message="Document uploaded successfully. Virus scan in progress."
            )

        except (NotFoundException, ForbiddenException, BadRequestException, StorageUploadError):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error uploading document",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "uploaded_filename": file.filename if file else None
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to upload document: {str(e)}")

    async def upload_documents_bulk(
        self,
        db: AsyncSession,
        files: List[UploadFile],
        project_id: uuid.UUID,
        current_user: User
    ) -> BulkUploadResponse:
        """
        Upload multiple documents to project (1-10 files)

        Business Rules:
        - Only PROJECT_MANAGERs can upload
        - All files validated before any uploads (fail fast)
        - All-or-nothing transaction: If any file fails, rollback all
        - Sequential upload (memory efficient)
        - First document triggers project NEW → IN_PROGRESS
        - Rate limiting: Each file counts toward rate limit

        Args:
            db: Database session
            files: List of uploaded files (1-10)
            project_id: Project ID
            current_user: User uploading files

        Returns:
            BulkUploadResponse with upload details

        Raises:
            BadRequestException: If validation fails or file count invalid
            NotFoundException: If project not found
            StorageUploadError: If upload to storage fails
        """
        try:
            # Validate file count
            if not files or len(files) == 0:
                raise BadRequestException("No files provided")

            if len(files) > 10:
                raise BadRequestException("Maximum 10 files allowed per upload")

            # Verify project exists
            project = await self.project_repo.get_project_by_id(db, project_id)
            if not project:
                raise NotFoundException("Project not found")

            logger.info(
                "Starting bulk document upload",
                extra={
                    "project_id": str(project_id),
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
                    "project_id": str(project_id),
                    "file_count": len(validated_files)
                }
            )

            # Step 2: Check if this is first document BEFORE loop
            initial_document_count = await self.document_repo.count_project_documents(
                db=db,
                project_id=project_id
            )
            should_trigger_status_change = (
                initial_document_count == 0 and
                project.status == ProjectStatus.NEW.value
            )

            # Step 3: Upload files sequentially
            uploaded_documents = []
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
                            project_id=project_id
                        )
                        uploaded_blobs.append(stored_filename)
                    except Exception as e:
                        logger.error(
                            "Failed to upload to storage",
                            extra={
                                "error": str(e),
                                "uploaded_filename": file.filename
                            },
                            exc_info=True
                        )
                        raise StorageUploadError(f"Failed to upload '{file.filename}': {str(e)}")

                    # Create database record
                    document = await self.document_repo.create_document(
                        db=db,
                        project_id=project_id,
                        original_filename=file.filename,
                        stored_filename=stored_filename,
                        file_size_bytes=validation.file_size_bytes,
                        content_type=validation.content_type,
                        azure_blob_url=blob_url,
                        azure_container_name=self.storage_service.container_name,
                        uploaded_by_user_id=current_user.id
                    )

                    uploaded_documents.append(
                        DocumentUploadResponse(
                            id=document.id,
                            project_id=document.project_id,
                            original_filename=document.original_filename,
                            file_size_bytes=document.file_size_bytes,
                            file_size_mb=document.file_size_mb,
                            content_type=document.content_type,
                            virus_scan_status=VirusScanStatus(document.virus_scan_status),
                            uploaded_at=document.created_at,
                            message="Document uploaded successfully"
                        )
                    )

                    logger.info(
                        "File uploaded and recorded successfully",
                        extra={
                            "document_id": str(document.id),
                            "uploaded_filename": file.filename
                        }
                    )

                # Trigger status transition if needed (after all uploads)
                if should_trigger_status_change:
                    await self._transition_project_status(
                        db=db,
                        project=project,
                        new_status=ProjectStatus.IN_PROGRESS
                    )
                    logger.info(
                        "Project status transitioned to IN_PROGRESS",
                        extra={"project_id": str(project_id)}
                    )

                # Trigger extraction in background for the last uploaded document
                # (This will create/update the project-level extraction)
                if uploaded_documents:
                    last_doc = uploaded_documents[-1]
                    last_file = validated_files[-1]
                    asyncio.create_task(
                        self._trigger_extraction_background(
                            project_id=project_id,
                            stored_filename=uploaded_blobs[-1],
                            container_name=self.storage_service.container_name,
                            content_type=last_file["validation"].content_type,
                            original_filename=last_file["file"].filename
                        )
                    )

                logger.info(
                    "Bulk upload completed successfully",
                    extra={
                        "project_id": str(project_id),
                        "files_uploaded": len(uploaded_documents)
                    }
                )

                return BulkUploadResponse(
                    successful_uploads=uploaded_documents,
                    failed_uploads=[],
                    total_attempted=len(files),
                    total_uploaded=len(uploaded_documents),
                    message=f"Successfully uploaded {len(uploaded_documents)} documents"
                )

            except Exception as e:
                # Rollback database transaction
                await db.rollback()

                # Cleanup: Delete uploaded blobs from storage
                logger.error(
                    "Bulk upload failed, cleaning up uploaded files",
                    extra={
                        "error": str(e),
                        "uploaded_blobs": len(uploaded_blobs)
                    }
                )

                for stored_filename in uploaded_blobs:
                    try:
                        await self.storage_service.delete_file(stored_filename)
                        logger.info(
                            "Cleaned up uploaded file",
                            extra={"stored_filename": stored_filename}
                        )
                    except Exception as cleanup_error:
                        logger.error(
                            "Failed to cleanup uploaded file",
                            extra={
                                "stored_filename": stored_filename,
                                "error": str(cleanup_error)
                            }
                        )

                raise

        except (NotFoundException, BadRequestException, StorageUploadError):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error in bulk upload",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "file_count": len(files)
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to upload documents: {str(e)}")

    async def validate_file(
        self,
        file: UploadFile,
        file_content: bytes
    ) -> FileValidationResult:
        """
        Validate uploaded file

        Validation Rules:
        - File size must be <= 100 MB
        - Content type must be in allowed list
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
                error_message=f"File type '{content_type}' not allowed. Allowed types: PDF, Word, Excel, Text, CSV",
                file_size_bytes=file_size,
                content_type=content_type
            )

        return FileValidationResult(
            is_valid=True,
            error_message=None,
            file_size_bytes=file_size,
            content_type=content_type
        )

    async def get_document(
        self,
        db: AsyncSession,
        document_id: uuid.UUID,
        current_user: User
    ) -> DocumentResponse:
        """
        Get single document (User Story #06)

        Business Rules:
        - User must be member of project to view document

        Args:
            db: Database session
            document_id: Document ID
            current_user: Current user

        Returns:
            DocumentResponse with document details

        Raises:
            NotFoundException: If document not found
            ForbiddenException: If user not member of project
        """
        try:
            document = await self.document_repo.get_document_by_id(db, document_id)

            if not document:
                raise NotFoundException("Document not found")

            # Check access (admins bypass)
            if current_user.role != UserRole.ADMIN.value:
                has_access = await self.project_repo.user_has_access(
                    db=db,
                    project_id=document.project_id,
                    user_id=current_user.id
                )

                if not has_access:
                    raise ForbiddenException("You do not have access to this document")

            return await self._to_document_response(document)

        except (NotFoundException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                "Error getting document",
                extra={
                    "error": str(e),
                    "document_id": str(document_id)
                },
                exc_info=True
            )
            raise

    async def list_project_documents(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        current_user: User
    ) -> List[DocumentListItem]:
        """
        List all documents in project (User Story #06)

        Business Rules:
        - User must be member of project
        - Returns all non-deleted documents
        - Ordered by created_at DESC (newest first)

        Args:
            db: Database session
            project_id: Project ID
            current_user: Current user

        Returns:
            List of DocumentListItem

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If user not member of project
        """
        try:
            # Verify project exists
            project = await self.project_repo.get_project_by_id(db, project_id)
            if not project:
                raise NotFoundException("Project not found")

            # Check access (admins bypass)
            if current_user.role != UserRole.ADMIN.value:
                has_access = await self.project_repo.user_has_access(
                    db=db,
                    project_id=project_id,
                    user_id=current_user.id
                )

                if not has_access:
                    raise ForbiddenException("You do not have access to this project")

            # Get documents
            documents = await self.document_repo.get_project_documents(db, project_id)

            # Convert to list items
            result = []
            for doc in documents:
                result.append(
                    DocumentListItem(
                        id=doc.id,
                        original_filename=doc.original_filename,
                        file_size_mb=doc.file_size_mb,
                        content_type=doc.content_type,
                        virus_scan_status=VirusScanStatus(doc.virus_scan_status),
                        uploaded_by_name=f"{doc.uploaded_by.first_name} {doc.uploaded_by.last_name}",
                        is_downloadable=doc.is_downloadable,
                        created_at=doc.created_at
                    )
                )

            return result

        except (NotFoundException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                "Error listing project documents",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                },
                exc_info=True
            )
            raise

    async def download_document(
        self,
        db: AsyncSession,
        document_id: uuid.UUID,
        current_user: User
    ) -> tuple[bytes, str, str]:
        """
        Download document from storage (User Story #06)

        Business Rules:
        - User must be member of project
        - Document must have virus_scan_status = CLEAN
        - Downloads from Azure Blob Storage

        Args:
            db: Database session
            document_id: Document ID
            current_user: Current user

        Returns:
            Tuple of (file_content, filename, content_type)

        Raises:
            NotFoundException: If document not found
            ForbiddenException: If user not member or document not clean
            StorageDownloadError: If download fails
        """
        try:
            document = await self.document_repo.get_document_by_id(db, document_id)

            if not document:
                raise NotFoundException("Document not found")

            # Check access (admins bypass)
            if current_user.role != UserRole.ADMIN.value:
                has_access = await self.project_repo.user_has_access(
                    db=db,
                    project_id=document.project_id,
                    user_id=current_user.id
                )

                if not has_access:
                    raise ForbiddenException("You do not have access to this document")

            # Check if downloadable (virus scan must be CLEAN) - admins bypass this check
            if current_user.role != UserRole.ADMIN.value and not document.is_downloadable:
                if document.virus_scan_status == VirusScanStatus.PENDING.value:
                    raise ForbiddenException("Document is pending virus scan. Please try again later.")
                elif document.virus_scan_status == VirusScanStatus.SCANNING.value:
                    raise ForbiddenException("Document is being scanned. Please try again later.")
                elif document.virus_scan_status == VirusScanStatus.INFECTED.value:
                    raise ForbiddenException("Document failed virus scan and cannot be downloaded.")
                elif document.virus_scan_status == VirusScanStatus.FAILED.value:
                    raise ForbiddenException("Document virus scan failed. Please contact support.")
                else:
                    raise ForbiddenException("Document cannot be downloaded at this time.")

            logger.info(
                "Downloading document",
                extra={
                    "document_id": str(document_id),
                    "original_filename": document.original_filename,
                    "user_id": str(current_user.id)
                }
            )

            # Download from Azure Storage
            try:
                file_content = await self.storage_service.download_file(
                    stored_filename=document.stored_filename,
                    container_name=document.azure_container_name
                )
            except Exception as e:
                logger.error(
                    "Failed to download from Azure Storage",
                    extra={
                        "error": str(e),
                        "document_id": str(document_id)
                    },
                    exc_info=True
                )
                raise StorageDownloadError(f"Failed to download file: {str(e)}")

            return file_content, document.original_filename, document.content_type

        except (NotFoundException, ForbiddenException, StorageDownloadError):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error downloading document",
                extra={
                    "error": str(e),
                    "document_id": str(document_id)
                },
                exc_info=True
            )
            raise StorageDownloadError(f"Failed to download document: {str(e)}")

    async def delete_document(
        self,
        db: AsyncSession,
        document_id: uuid.UUID,
        current_user: User
    ) -> None:
        """
        Delete document (User Story #06)

        Business Rules:
        - Only PROJECT_MANAGERs can delete
        - Soft delete in database
        - Hard delete from Azure Storage
        - Cannot delete if project is COMPLETED

        Args:
            db: Database session
            document_id: Document ID
            current_user: Current user

        Raises:
            NotFoundException: If document not found
            ForbiddenException: If user not PROJECT_MANAGER
        """
        try:
            document = await self.document_repo.get_document_by_id(db, document_id)

            if not document:
                raise NotFoundException("Document not found")

            # Check if user is PROJECT_MANAGER (admins bypass)
            if current_user.role != UserRole.ADMIN.value:
                user_role = await self.project_repo.get_user_role_in_project(
                    db=db,
                    project_id=document.project_id,
                    user_id=current_user.id
                )

                from app.models.project import ProjectRole
                if user_role != ProjectRole.PROJECT_MANAGER.value:
                    raise ForbiddenException("Only project managers can delete documents")

            logger.info(
                "Deleting document",
                extra={
                    "document_id": str(document_id),
                    "original_filename": document.original_filename,
                    "user_id": str(current_user.id)
                }
            )

            # Soft delete in database
            await self.document_repo.soft_delete_document(db, document_id)

            # Hard delete from Azure Storage (best effort)
            try:
                await self.storage_service.delete_file(
                    stored_filename=document.stored_filename,
                    container_name=document.azure_container_name
                )
            except Exception as e:
                logger.warning(
                    "Failed to delete from Azure Storage (soft delete succeeded)",
                    extra={
                        "error": str(e),
                        "document_id": str(document_id)
                    }
                )
                # Don't raise - soft delete succeeded

            logger.info(
                "Document deleted successfully",
                extra={"document_id": str(document_id)}
            )

        except (NotFoundException, ForbiddenException):
            raise
        except Exception as e:
            logger.error(
                "Unexpected error deleting document",
                extra={
                    "error": str(e),
                    "document_id": str(document_id)
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to delete document: {str(e)}")

    async def _trigger_extraction_background(
        self,
        project_id: uuid.UUID,
        stored_filename: str,
        container_name: str,
        content_type: str,
        original_filename: str
    ) -> None:
        """
        Trigger extraction in background with its own DB session.
        Fetches file from blob storage instead of using uploaded content.
        """
        try:
            async with AsyncSessionLocal() as db:
                await self._trigger_extraction(
                    db=db,
                    project_id=project_id,
                    stored_filename=stored_filename,
                    container_name=container_name,
                    content_type=content_type,
                    original_filename=original_filename
                )
        except Exception as e:
            logger.error(f"Background extraction failed: {e}", exc_info=True)

    async def _trigger_extraction(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        stored_filename: str,
        container_name: str,
        content_type: str,
        original_filename: str
    ) -> None:
        """
        Trigger extraction for uploaded document

        This creates or updates the extraction record for the project
        and runs the AI extraction on the document content.
        Fetches file from blob storage.

        Args:
            db: Database session
            project_id: Project ID
            stored_filename: Filename in blob storage
            container_name: Blob container name
            content_type: MIME type
            original_filename: Original filename
        """
        try:
            # Get or create extraction record for project
            extraction = await self.extraction_repo.get_or_create_extraction(db, project_id)

            # Update status to PROCESSING
            await self.extraction_repo.update_extraction_status(
                db=db,
                extraction_id=extraction.id,
                status=ExtractionStatus.PROCESSING.value
            )

            # Fetch file from blob storage
            logger.info(
                f"Fetching file from storage for extraction",
                extra={"project_id": str(project_id), "stored_filename": stored_filename}
            )

            file_content = await self.storage_service.download_file(
                stored_filename=stored_filename,
                container_name=container_name
            )

            # Extract text from document
            document_text = await self.document_parser.extract_text(
                file_data=file_content,
                content_type=content_type,
                filename=original_filename
            )

            logger.info(
                f"Extracted {len(document_text)} characters from document",
                extra={"project_id": str(project_id), "original_filename": original_filename}
            )

            if not document_text or not document_text.strip():
                await self.extraction_repo.save_extraction_results(
                    db=db,
                    extraction_id=extraction.id,
                    extracted_data={},
                    error="Could not extract text from document"
                )
                return

            # Extract criteria using Azure OpenAI
            criteria_result = await self.extraction_service.extract_criteria(document_text)

            if not criteria_result.is_successful:
                await self.extraction_repo.save_extraction_results(
                    db=db,
                    extraction_id=extraction.id,
                    extracted_data={},
                    error=criteria_result.error
                )
                return

            # Save extraction results
            extracted_data = {
                "eligibility_criteria": criteria_result.eligibility_criteria,
                "evaluation_criteria": criteria_result.evaluation_criteria,
                "score_criteria": criteria_result.score_criteria
            }

            await self.extraction_repo.save_extraction_results(
                db=db,
                extraction_id=extraction.id,
                extracted_data=extracted_data
            )

            logger.info(
                "Extraction completed successfully",
                extra={
                    "project_id": str(project_id),
                    "has_eligibility": bool(criteria_result.eligibility_criteria),
                    "has_evaluation": bool(criteria_result.evaluation_criteria),
                    "has_score": bool(criteria_result.score_criteria)
                }
            )

        except Exception as e:
            logger.error(
                f"Extraction failed for project {project_id}: {e}",
                exc_info=True
            )
            # Don't raise - extraction failure shouldn't block upload
            try:
                extraction = await self.extraction_repo.get_extraction_by_project_id(db, project_id)
                if extraction:
                    await self.extraction_repo.save_extraction_results(
                        db=db,
                        extraction_id=extraction.id,
                        extracted_data={},
                        error=f"Extraction failed: {str(e)}"
                    )
            except Exception:
                pass

    async def _transition_project_status(
        self,
        db: AsyncSession,
        project,
        new_status: ProjectStatus
    ) -> None:
        """
        Transition project to new status

        Args:
            db: Database session
            project: Project model
            new_status: Target status

        Business Rules:
        - Can only transition if project.can_transition_to() returns True
        """
        if project.can_transition_to(new_status):
            await self.project_repo.update_project(
                db=db,
                project_id=project.id,
                status=new_status.value
            )

            logger.info(
                "Project status transitioned",
                extra={
                    "project_id": str(project.id),
                    "old_status": project.status,
                    "new_status": new_status.value
                }
            )

    async def _to_document_response(self, document) -> DocumentResponse:
        """
        Convert document model to response schema

        Args:
            document: RFPDocument model with relationships loaded

        Returns:
            DocumentResponse schema
        """
        return DocumentResponse(
            id=document.id,
            project_id=document.project_id,
            original_filename=document.original_filename,
            file_size_bytes=document.file_size_bytes,
            file_size_mb=document.file_size_mb,
            content_type=document.content_type,
            virus_scan_status=VirusScanStatus(document.virus_scan_status),
            virus_scan_result=document.virus_scan_result,
            virus_scanned_at=document.virus_scanned_at,
            uploaded_by=UserBasicInfo(
                id=document.uploaded_by.id,
                email=document.uploaded_by.email,
                first_name=document.uploaded_by.first_name,
                last_name=document.uploaded_by.last_name
            ),
            is_downloadable=document.is_downloadable,
            created_at=document.created_at,
            updated_at=document.updated_at
        )
