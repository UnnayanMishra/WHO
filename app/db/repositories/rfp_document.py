"""
RFP Document Repository

Purpose:
    Database operations for RFP documents (User Story #06)

    Handles all CRUD operations and queries for:
    - RFP documents
    - Virus scan status tracking
    - Project document listings

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.

Usage:
    from app.db.repositories.rfp_document import RFPDocumentRepository

    repo = RFPDocumentRepository()
    document = await repo.create_document(db, document_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import datetime
import uuid
import logging

from app.models.rfp_document import RFPDocument, VirusScanStatus
from app.models.user import User

logger = logging.getLogger("rfp_tool.repository.rfp_document")


class RFPDocumentRepository:
    """
    Repository for RFP document database operations

    Methods:
    - create_document: Create new document record
    - get_document_by_id: Get single document with relationships
    - get_project_documents: Get all documents for a project
    - update_virus_scan_status: Update scan status
    - soft_delete_document: Mark document as deleted
    - count_project_documents: Count documents in project
    """

    async def create_document(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        original_filename: str,
        stored_filename: str,
        file_size_bytes: int,
        content_type: str,
        azure_blob_url: str,
        azure_container_name: str,
        uploaded_by_user_id: uuid.UUID
    ) -> RFPDocument:
        """
        Create a new document record

        Args:
            db: Database session
            project_id: Project ID
            original_filename: Original filename
            stored_filename: Unique filename in storage
            file_size_bytes: File size in bytes
            content_type: MIME type
            azure_blob_url: Full Azure blob URL
            azure_container_name: Azure container name
            uploaded_by_user_id: User who uploaded

        Returns:
            Created document

        Raises:
            Exception: If database error occurs
        """
        try:
            document = RFPDocument(
                id=uuid.uuid4(),
                project_id=project_id,
                original_filename=original_filename,
                stored_filename=stored_filename,
                file_size_bytes=file_size_bytes,
                content_type=content_type,
                azure_blob_url=azure_blob_url,
                azure_container_name=azure_container_name,
                virus_scan_status=VirusScanStatus.PENDING.value,
                uploaded_by_user_id=uploaded_by_user_id,
                created_at=datetime.utcnow(),
                updated_at=datetime.utcnow()
            )

            db.add(document)
            await db.commit()
            await db.refresh(document)

            logger.info(
                "Document record created",
                extra={
                    "document_id": str(document.id),
                    "project_id": str(project_id),
                    "original_filename": original_filename,
                    "file_size_bytes": file_size_bytes
                }
            )

            return document

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error creating document record",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "original_filename": original_filename
                },
                exc_info=True
            )
            raise

    async def get_document_by_id(
        self,
        db: AsyncSession,
        document_id: uuid.UUID,
        include_deleted: bool = False
    ) -> Optional[RFPDocument]:
        """
        Get document by ID with all relationships loaded

        Args:
            db: Database session
            document_id: Document ID
            include_deleted: Include soft-deleted documents

        Returns:
            Document or None if not found
        """
        try:
            query = select(RFPDocument).where(RFPDocument.id == document_id)

            if not include_deleted:
                query = query.where(RFPDocument.deleted_at.is_(None))

            # Load relationships
            query = query.options(
                selectinload(RFPDocument.uploaded_by),
                selectinload(RFPDocument.project)
            )

            result = await db.execute(query)
            document = result.scalar_one_or_none()

            return document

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

    async def get_project_documents(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> List[RFPDocument]:
        """
        Get all documents for a project

        Args:
            db: Database session
            project_id: Project ID
            include_deleted: Include soft-deleted documents

        Returns:
            List of documents ordered by created_at DESC (newest first)
        """
        try:
            query = (
                select(RFPDocument)
                .where(RFPDocument.project_id == project_id)
                .options(selectinload(RFPDocument.uploaded_by))
                .order_by(RFPDocument.created_at.desc())
            )

            if not include_deleted:
                query = query.where(RFPDocument.deleted_at.is_(None))

            result = await db.execute(query)
            documents = result.scalars().all()

            logger.debug(
                "Retrieved project documents",
                extra={
                    "project_id": str(project_id),
                    "count": len(documents)
                }
            )

            return list(documents)

        except Exception as e:
            logger.error(
                "Error getting project documents",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                },
                exc_info=True
            )
            raise

    async def update_virus_scan_status(
        self,
        db: AsyncSession,
        document_id: uuid.UUID,
        virus_scan_status: str,
        virus_scan_result: Optional[str] = None
    ) -> Optional[RFPDocument]:
        """
        Update virus scan status for a document

        Args:
            db: Database session
            document_id: Document ID
            virus_scan_status: New scan status
            virus_scan_result: Scan result details

        Returns:
            Updated document or None if not found
        """
        try:
            document = await self.get_document_by_id(db, document_id)

            if not document:
                return None

            document.virus_scan_status = virus_scan_status
            document.virus_scan_result = virus_scan_result
            document.virus_scanned_at = datetime.utcnow()
            document.updated_at = datetime.utcnow()

            await db.commit()
            await db.refresh(document)

            logger.info(
                "Virus scan status updated",
                extra={
                    "document_id": str(document_id),
                    "status": virus_scan_status,
                    "result": virus_scan_result
                }
            )

            return document

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error updating virus scan status",
                extra={
                    "error": str(e),
                    "document_id": str(document_id)
                },
                exc_info=True
            )
            raise

    async def soft_delete_document(
        self,
        db: AsyncSession,
        document_id: uuid.UUID
    ) -> bool:
        """
        Soft delete document (User Story #06)

        Sets deleted_at timestamp instead of actually deleting.

        Args:
            db: Database session
            document_id: Document ID

        Returns:
            True if deleted, False if not found
        """
        try:
            document = await self.get_document_by_id(db, document_id)

            if not document:
                return False

            document.deleted_at = datetime.utcnow()

            await db.commit()

            logger.info(
                "Document soft deleted",
                extra={"document_id": str(document_id)}
            )

            return True

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error deleting document",
                extra={
                    "error": str(e),
                    "document_id": str(document_id)
                },
                exc_info=True
            )
            raise

    async def count_project_documents(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> int:
        """
        Count documents in a project

        Args:
            db: Database session
            project_id: Project ID
            include_deleted: Include soft-deleted documents

        Returns:
            Number of documents
        """
        try:
            query = select(func.count(RFPDocument.id)).where(
                RFPDocument.project_id == project_id
            )

            if not include_deleted:
                query = query.where(RFPDocument.deleted_at.is_(None))

            result = await db.execute(query)
            count = result.scalar_one()

            return count

        except Exception as e:
            logger.error(
                "Error counting project documents",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                },
                exc_info=True
            )
            raise

    async def get_documents_by_scan_status(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        scan_status: str
    ) -> List[RFPDocument]:
        """
        Get documents by virus scan status

        Args:
            db: Database session
            project_id: Project ID
            scan_status: Virus scan status to filter by

        Returns:
            List of documents with specified scan status
        """
        try:
            query = (
                select(RFPDocument)
                .where(
                    and_(
                        RFPDocument.project_id == project_id,
                        RFPDocument.virus_scan_status == scan_status,
                        RFPDocument.deleted_at.is_(None)
                    )
                )
                .options(selectinload(RFPDocument.uploaded_by))
                .order_by(RFPDocument.created_at.desc())
            )

            result = await db.execute(query)
            documents = result.scalars().all()

            return list(documents)

        except Exception as e:
            logger.error(
                "Error getting documents by scan status",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "scan_status": scan_status
                },
                exc_info=True
            )
            raise
