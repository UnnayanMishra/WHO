"""
Azure Blob Storage Service

Purpose:
    Service for uploading/downloading files to Azure Blob Storage (User Story #06)

    Provides:
    - File upload with retry logic
    - File download with streaming
    - File deletion
    - Exponential backoff retry strategy

AI Context:
    Uses azure-storage-blob SDK with async support.
    Implements exponential backoff for transient failures (3 retries, 2^attempt wait).
    All operations are logged for troubleshooting.

Usage:
    from app.services.azure_storage import AzureStorageService

    service = AzureStorageService()
    blob_url = await service.upload_file(file_data, filename, container_name)
"""

import asyncio
import logging
import uuid
from typing import BinaryIO, Optional, Tuple
from datetime import datetime, timedelta
from io import BytesIO

from azure.storage.blob.aio import BlobServiceClient, ContainerClient, BlobClient
from azure.storage.blob import ContentSettings
from azure.core.exceptions import (
    AzureError,
    ResourceNotFoundError,
    ResourceExistsError,
    HttpResponseError
)

from app.core.config import settings
from app.core.exceptions import (
    StorageUploadError,
    StorageDownloadError,
    StorageDeleteError
)

logger = logging.getLogger("rfp_tool.service.azure_storage")


class AzureStorageService:
    """
    Service for Azure Blob Storage operations

    Methods:
    - upload_file: Upload file with retry logic
    - download_file: Download file as bytes
    - delete_file: Delete file from storage
    - generate_download_url: Generate SAS URL for download
    - _retry_with_backoff: Retry helper with exponential backoff

    Configuration:
    - AZURE_STORAGE_CONNECTION_STRING: Connection string from settings
    - AZURE_STORAGE_CONTAINER_DOCUMENTS: Container for RFP documents
    - Max retries: 3
    - Backoff: 2^attempt seconds
    """

    def __init__(self):
        """
        Initialize Azure Blob Storage client

        Raises:
            ValueError: If connection string not configured
        """
        self.connection_string = settings.AZURE_STORAGE_CONNECTION_STRING
        self.container_name = settings.AZURE_STORAGE_CONTAINER_DOCUMENTS

        if not self.connection_string or self.connection_string.startswith("DefaultEndpointsProtocol=https;AccountName=aiportaldenwstg;AccountKey=..."):
            logger.warning("Azure Storage connection string not configured. Storage operations will fail.")
            self.blob_service_client = None
        else:
            try:
                self.blob_service_client = BlobServiceClient.from_connection_string(
                    self.connection_string
                )
                logger.info(
                    "Azure Blob Storage client initialized",
                    extra={
                        "container": self.container_name,
                        "account": settings.AZURE_STORAGE_ACCOUNT
                    }
                )
            except Exception as e:
                logger.error(
                    "Failed to initialize Azure Blob Storage client",
                    extra={"error": str(e)},
                    exc_info=True
                )
                self.blob_service_client = None

    async def ensure_container_exists(self, container_name: str) -> None:
        """
        Create container if it doesn't exist (auto-initialization)

        Args:
            container_name: Name of container to create

        Raises:
            AzureError: If container creation fails (not if already exists)

        Business Rules:
            - Creates container with private access (blob-level auth required)
            - Idempotent: Safe to call multiple times
            - Called on application startup for all required containers
            - Uses project-specific naming: rfp-evaluation-{type}

        AI Context:
            This enables automatic container creation in shared storage account.
            Each project gets its own containers with consistent naming.
        """
        if not self.blob_service_client:
            logger.warning(
                f"Cannot ensure container '{container_name}' exists - storage client not initialized"
            )
            return

        try:
            container_client = self.blob_service_client.get_container_client(container_name)

            # Try to create container (will raise ResourceExistsError if exists)
            await container_client.create_container(
                public_access=None  # Private access only
            )

            logger.info(
                f"Created new container in Azure Storage",
                extra={
                    "container_name": container_name,
                    "account": settings.AZURE_STORAGE_ACCOUNT
                }
            )

        except ResourceExistsError:
            # Container already exists - this is expected and OK
            logger.debug(
                f"Container already exists (expected)",
                extra={"container_name": container_name}
            )

        except Exception as e:
            logger.error(
                f"Failed to create container",
                extra={
                    "container_name": container_name,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise

    async def initialize_all_containers(self) -> None:
        """
        Initialize all required containers for the application

        Creates all containers defined in settings if they don't exist.
        Called on application startup to ensure storage is ready.

        Containers Created:
            - rfp-evaluation-documents (RFP source documents)
            - rfp-evaluation-proposals (vendor proposals)
            - rfp-evaluation-exports (generated reports)
            - rfp-evaluation-templates (document templates)

        Business Rules:
            - Only creates containers that don't exist
            - Logs warnings but doesn't fail if creation fails
            - Used in shared storage account with multiple projects

        AI Context:
            Auto-creates all containers on app startup.
            Shared storage account uses project-specific container names.
        """
        if not self.blob_service_client:
            logger.warning("Storage client not initialized. Skipping container initialization.")
            return

        containers = [
            settings.AZURE_STORAGE_CONTAINER_DOCUMENTS,
            settings.AZURE_STORAGE_CONTAINER_PROPOSALS,
            settings.AZURE_STORAGE_CONTAINER_EXPORTS,
            settings.AZURE_STORAGE_CONTAINER_TEMPLATES,
        ]

        logger.info(
            f"Initializing {len(containers)} Azure Storage containers",
            extra={"containers": containers}
        )

        for container in containers:
            try:
                await self.ensure_container_exists(container)
            except Exception as e:
                # Log error but continue with other containers
                logger.error(
                    f"Failed to initialize container '{container}': {e}",
                    extra={"container": container, "error": str(e)}
                )

        logger.info("Azure Storage container initialization complete")

    async def upload_file(
        self,
        file_data: bytes,
        original_filename: str,
        content_type: str,
        project_id: uuid.UUID,
        container_name: Optional[str] = None,
        vendor_id: Optional[uuid.UUID] = None
    ) -> Tuple[str, str]:
        """
        Upload file to Azure Blob Storage with retry logic

        Args:
            file_data: File content as bytes
            original_filename: Original filename
            content_type: MIME type (e.g., application/pdf)
            project_id: Project ID (used in blob path)
            container_name: Optional container name (defaults to documents container)
            vendor_id: Optional vendor ID (used for vendor proposals subfolder)

        Returns:
            Tuple of (blob_url, stored_filename)

        Raises:
            StorageUploadError: If upload fails after retries

        Business Rules:
        - Stored filename format for documents: document_upload/{project_id}/{uuid}_{original_filename}
        - Stored filename format for proposals: vendor_proposals/{project_id}/{vendor_id}/{uuid}_{original_filename}
        - 3 retry attempts with exponential backoff
        - Metadata includes original filename and upload timestamp
        """
        if not self.blob_service_client:
            raise StorageUploadError("Azure Storage client not initialized. Check configuration.")

        container = container_name or self.container_name

        # Generate unique stored filename
        unique_id = uuid.uuid4()
        if vendor_id:
            # Vendor proposal path: vendor_proposals/{project_id}/{vendor_id}/{uuid}_{filename}
            stored_filename = f"vendor_proposals/{project_id}/{vendor_id}/{unique_id}_{original_filename}"
        else:
            # Document upload path: document_upload/{project_id}/{uuid}_{filename}
            stored_filename = f"document_upload/{project_id}/{unique_id}_{original_filename}"

        logger.info(
            "Starting file upload",
            extra={
                "original_filename": original_filename,
                "stored_filename": stored_filename,
                "container": container,
                "file_size_bytes": len(file_data),
                "content_type": content_type
            }
        )

        try:
            # Upload with retry logic
            blob_url = await self._retry_with_backoff(
                operation=self._upload_blob,
                file_data=file_data,
                container=container,
                stored_filename=stored_filename,
                content_type=content_type,
                original_filename=original_filename
            )

            logger.info(
                "File uploaded successfully",
                extra={
                    "stored_filename": stored_filename,
                    "blob_url": blob_url,
                    "file_size_bytes": len(file_data)
                }
            )

            return blob_url, stored_filename

        except Exception as e:
            logger.error(
                "File upload failed after retries",
                extra={
                    "stored_filename": stored_filename,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise StorageUploadError(
                f"Failed to upload file to Azure Storage: {str(e)}"
            )

    async def _upload_blob(
        self,
        file_data: bytes,
        container: str,
        stored_filename: str,
        content_type: str,
        original_filename: str
    ) -> str:
        """
        Internal method to upload blob (wrapped by retry logic)

        Args:
            file_data: File content
            container: Container name
            stored_filename: Unique filename in storage
            content_type: MIME type
            original_filename: Original filename

        Returns:
            Blob URL

        Raises:
            AzureError: If upload fails
        """
        blob_client = self.blob_service_client.get_blob_client(
            container=container,
            blob=stored_filename
        )

        # Upload blob with metadata
        await blob_client.upload_blob(
            file_data,
            overwrite=False,  # Don't overwrite existing blobs
            content_settings=ContentSettings(
                content_type=content_type
            ),
            metadata={
                "original_filename": original_filename,
                "uploaded_at": datetime.utcnow().isoformat()
            }
        )

        return blob_client.url

    async def download_file(
        self,
        stored_filename: str,
        container_name: Optional[str] = None
    ) -> bytes:
        """
        Download file from Azure Blob Storage

        Args:
            stored_filename: Unique filename in storage
            container_name: Optional container name (defaults to documents container)

        Returns:
            File content as bytes

        Raises:
            StorageDownloadError: If download fails

        Business Rules:
        - Only downloadable if virus_scan_status = 'clean' (checked by service layer)
        """
        if not self.blob_service_client:
            raise StorageDownloadError("Azure Storage client not initialized. Check configuration.")

        container = container_name or self.container_name

        logger.info(
            "Starting file download",
            extra={
                "stored_filename": stored_filename,
                "container": container
            }
        )

        try:
            blob_client = self.blob_service_client.get_blob_client(
                container=container,
                blob=stored_filename
            )

            # Download blob content
            download_stream = await blob_client.download_blob()
            file_data = await download_stream.readall()

            logger.info(
                "File downloaded successfully",
                extra={
                    "stored_filename": stored_filename,
                    "file_size_bytes": len(file_data)
                }
            )

            return file_data

        except ResourceNotFoundError:
            logger.error(
                "File not found in storage",
                extra={"stored_filename": stored_filename}
            )
            raise StorageDownloadError(f"File not found: {stored_filename}")

        except Exception as e:
            logger.error(
                "File download failed",
                extra={
                    "stored_filename": stored_filename,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise StorageDownloadError(
                f"Failed to download file from Azure Storage: {str(e)}"
            )

    async def delete_file(
        self,
        stored_filename: str,
        container_name: Optional[str] = None
    ) -> bool:
        """
        Delete file from Azure Blob Storage

        Args:
            stored_filename: Unique filename in storage
            container_name: Optional container name (defaults to documents container)

        Returns:
            True if deleted, False if not found

        Raises:
            StorageDeleteError: If deletion fails

        Business Rules:
        - Soft delete in database, hard delete in storage
        - Only PROJECT_MANAGERS can delete (enforced at API layer)
        """
        if not self.blob_service_client:
            raise StorageDeleteError("Azure Storage client not initialized. Check configuration.")

        container = container_name or self.container_name

        logger.info(
            "Starting file deletion",
            extra={
                "stored_filename": stored_filename,
                "container": container
            }
        )

        try:
            blob_client = self.blob_service_client.get_blob_client(
                container=container,
                blob=stored_filename
            )

            # Delete blob
            await blob_client.delete_blob()

            logger.info(
                "File deleted successfully",
                extra={"stored_filename": stored_filename}
            )

            return True

        except ResourceNotFoundError:
            logger.warning(
                "File not found in storage (already deleted?)",
                extra={"stored_filename": stored_filename}
            )
            return False

        except Exception as e:
            logger.error(
                "File deletion failed",
                extra={
                    "stored_filename": stored_filename,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise StorageDeleteError(
                f"Failed to delete file from Azure Storage: {str(e)}"
            )

    async def generate_download_url(
        self,
        stored_filename: str,
        container_name: Optional[str] = None,
        expiry_hours: int = 1
    ) -> str:
        """
        Generate SAS URL for temporary file download

        Args:
            stored_filename: Unique filename in storage
            container_name: Optional container name (defaults to documents container)
            expiry_hours: URL expiry time in hours (default: 1)

        Returns:
            Temporary download URL with SAS token

        Raises:
            StorageDownloadError: If URL generation fails

        Business Rules:
        - URL expires after specified hours
        - Read-only access
        - Only for CLEAN documents
        """
        if not self.blob_service_client:
            raise StorageDownloadError("Azure Storage client not initialized. Check configuration.")

        container = container_name or self.container_name

        try:
            blob_client = self.blob_service_client.get_blob_client(
                container=container,
                blob=stored_filename
            )

            # Generate SAS token
            from azure.storage.blob import generate_blob_sas, BlobSasPermissions

            sas_token = generate_blob_sas(
                account_name=blob_client.account_name,
                container_name=container,
                blob_name=stored_filename,
                account_key=settings.AZURE_STORAGE_KEY,
                permission=BlobSasPermissions(read=True),
                expiry=datetime.utcnow() + timedelta(hours=expiry_hours)
            )

            download_url = f"{blob_client.url}?{sas_token}"

            logger.info(
                "Generated download URL",
                extra={
                    "stored_filename": stored_filename,
                    "expiry_hours": expiry_hours
                }
            )

            return download_url

        except Exception as e:
            logger.error(
                "Failed to generate download URL",
                extra={
                    "stored_filename": stored_filename,
                    "error": str(e)
                },
                exc_info=True
            )
            raise StorageDownloadError(
                f"Failed to generate download URL: {str(e)}"
            )

    async def _retry_with_backoff(
        self,
        operation,
        max_retries: int = 3,
        **kwargs
    ):
        """
        Retry operation with exponential backoff

        Args:
            operation: Async function to retry
            max_retries: Maximum number of retry attempts (default: 3)
            **kwargs: Arguments to pass to operation

        Returns:
            Result from operation

        Raises:
            Last exception if all retries fail

        Retry Strategy:
        - Attempt 1: Immediate
        - Attempt 2: Wait 2^1 = 2 seconds
        - Attempt 3: Wait 2^2 = 4 seconds
        - Attempt 4: Wait 2^3 = 8 seconds
        """
        last_exception = None

        for attempt in range(max_retries + 1):
            try:
                return await operation(**kwargs)

            except (HttpResponseError, AzureError) as e:
                last_exception = e

                if attempt < max_retries:
                    wait_time = 2 ** attempt
                    logger.warning(
                        f"Operation failed (attempt {attempt + 1}/{max_retries + 1}). Retrying in {wait_time}s",
                        extra={
                            "error": str(e),
                            "attempt": attempt + 1,
                            "wait_time": wait_time
                        }
                    )
                    await asyncio.sleep(wait_time)
                else:
                    logger.error(
                        f"Operation failed after {max_retries + 1} attempts",
                        extra={
                            "error": str(e),
                            "attempts": max_retries + 1
                        }
                    )

        raise last_exception
