"""
Vendor Proposal Repository

Purpose:
    Database operations for vendor proposals (User Story #07)

    Handles all CRUD operations and queries for:
    - Vendor proposal documents
    - Virus scan status tracking (auto-approved for MVP)
    - Vendor proposal listings

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.
    Virus scanning is placeholder (auto-approved as CLEAN).

Usage:
    from app.db.repositories.vendor_proposal import VendorProposalRepository

    repo = VendorProposalRepository()
    proposal = await repo.create_proposal(db, proposal_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import datetime
import uuid
import logging

from app.models.vendor_proposal import VendorProposal
from app.models.rfp_document import VirusScanStatus
from app.models.vendor import Vendor
from app.models.user import User

logger = logging.getLogger("rfp_tool.repository.vendor_proposal")


class VendorProposalRepository:
    """
    Repository for vendor proposal database operations

    Methods:
    - create_proposal: Create new proposal record
    - get_proposal_by_id: Get single proposal with relationships
    - get_vendor_proposals: Get all proposals for a vendor
    - get_project_proposals: Get all proposals for a project
    - update_virus_scan_status: Update scan status (placeholder)
    - soft_delete_proposal: Mark proposal as deleted
    - count_vendor_proposals: Count proposals for a vendor
    """

    async def create_proposal(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        project_id: uuid.UUID,
        original_filename: str,
        stored_filename: str,
        file_size_bytes: int,
        content_type: str,
        azure_blob_url: str,
        azure_container_name: str,
        uploaded_by_user_id: uuid.UUID,
        sharepoint_url: Optional[str] = None
    ) -> VendorProposal:
        """
        Create a new vendor proposal record

        Args:
            db: Database session
            vendor_id: Vendor ID
            project_id: Project ID
            original_filename: Original filename
            stored_filename: Unique filename in storage
            file_size_bytes: File size in bytes
            content_type: MIME type
            azure_blob_url: Full Azure blob URL
            azure_container_name: Azure container name
            uploaded_by_user_id: User who uploaded
            sharepoint_url: Optional SharePoint URL

        Returns:
            Created proposal

        Raises:
            Exception: If database error occurs
        """
        try:
            proposal = VendorProposal(
                id=uuid.uuid4(),
                vendor_id=vendor_id,
                project_id=project_id,
                original_filename=original_filename,
                stored_filename=stored_filename,
                file_size_bytes=file_size_bytes,
                content_type=content_type,
                azure_blob_url=azure_blob_url,
                azure_container_name=azure_container_name,
                sharepoint_url=sharepoint_url,
                virus_scan_status=VirusScanStatus.CLEAN.value,  # Auto-approved for MVP
                virus_scan_result="Auto-approved (MVP placeholder)",
                virus_scanned_at=datetime.utcnow(),
                uploaded_by_user_id=uploaded_by_user_id,
                created_at=datetime.utcnow(),
                updated_at=datetime.utcnow()
            )

            db.add(proposal)
            await db.commit()
            await db.refresh(proposal)

            logger.info(
                "Vendor proposal record created",
                extra={
                    "proposal_id": str(proposal.id),
                    "vendor_id": str(vendor_id),
                    "project_id": str(project_id),
                    "original_filename": original_filename,
                    "file_size_bytes": file_size_bytes
                }
            )

            return proposal

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error creating vendor proposal record",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id),
                    "project_id": str(project_id),
                    "original_filename": original_filename
                },
                exc_info=True
            )
            raise

    async def get_proposal_by_id(
        self,
        db: AsyncSession,
        proposal_id: uuid.UUID,
        include_deleted: bool = False
    ) -> Optional[VendorProposal]:
        """
        Get proposal by ID with all relationships loaded

        Args:
            db: Database session
            proposal_id: Proposal ID
            include_deleted: Include soft-deleted proposals

        Returns:
            Proposal or None if not found
        """
        try:
            query = select(VendorProposal).where(VendorProposal.id == proposal_id)

            if not include_deleted:
                query = query.where(VendorProposal.deleted_at.is_(None))

            # Load relationships
            query = query.options(
                selectinload(VendorProposal.vendor),
                selectinload(VendorProposal.project),
                selectinload(VendorProposal.uploaded_by)
            )

            result = await db.execute(query)
            proposal = result.scalar_one_or_none()

            return proposal

        except Exception as e:
            logger.error(
                "Error getting vendor proposal",
                extra={
                    "error": str(e),
                    "proposal_id": str(proposal_id)
                },
                exc_info=True
            )
            raise

    async def get_vendor_proposals(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        include_deleted: bool = False
    ) -> List[VendorProposal]:
        """
        Get all proposals for a vendor

        Args:
            db: Database session
            vendor_id: Vendor ID
            include_deleted: Include soft-deleted proposals

        Returns:
            List of proposals ordered by created_at DESC (newest first)
        """
        try:
            query = (
                select(VendorProposal)
                .where(VendorProposal.vendor_id == vendor_id)
                .options(selectinload(VendorProposal.uploaded_by))
                .order_by(VendorProposal.created_at.desc())
            )

            if not include_deleted:
                query = query.where(VendorProposal.deleted_at.is_(None))

            result = await db.execute(query)
            proposals = result.scalars().all()

            logger.debug(
                "Retrieved vendor proposals",
                extra={
                    "vendor_id": str(vendor_id),
                    "count": len(proposals)
                }
            )

            return list(proposals)

        except Exception as e:
            logger.error(
                "Error getting vendor proposals",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id)
                },
                exc_info=True
            )
            raise

    async def get_project_proposals(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> List[VendorProposal]:
        """
        Get all proposals for a project

        Args:
            db: Database session
            project_id: Project ID
            include_deleted: Include soft-deleted proposals

        Returns:
            List of proposals ordered by created_at DESC (newest first)
        """
        try:
            query = (
                select(VendorProposal)
                .where(VendorProposal.project_id == project_id)
                .options(
                    selectinload(VendorProposal.vendor),
                    selectinload(VendorProposal.uploaded_by)
                )
                .order_by(VendorProposal.created_at.desc())
            )

            if not include_deleted:
                query = query.where(VendorProposal.deleted_at.is_(None))

            result = await db.execute(query)
            proposals = result.scalars().all()

            logger.debug(
                "Retrieved project proposals",
                extra={
                    "project_id": str(project_id),
                    "count": len(proposals)
                }
            )

            return list(proposals)

        except Exception as e:
            logger.error(
                "Error getting project proposals",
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
        proposal_id: uuid.UUID,
        virus_scan_status: str,
        virus_scan_result: Optional[str] = None
    ) -> Optional[VendorProposal]:
        """
        Update virus scan status for a proposal

        Note: This is a placeholder for future virus scanning implementation.
        For MVP, all files are auto-approved as CLEAN.

        Args:
            db: Database session
            proposal_id: Proposal ID
            virus_scan_status: New scan status
            virus_scan_result: Scan result details

        Returns:
            Updated proposal or None if not found
        """
        try:
            proposal = await self.get_proposal_by_id(db, proposal_id)

            if not proposal:
                return None

            proposal.virus_scan_status = virus_scan_status
            proposal.virus_scan_result = virus_scan_result
            proposal.virus_scanned_at = datetime.utcnow()
            proposal.updated_at = datetime.utcnow()

            await db.commit()
            await db.refresh(proposal)

            logger.info(
                "Vendor proposal virus scan status updated",
                extra={
                    "proposal_id": str(proposal_id),
                    "virus_scan_status": virus_scan_status
                }
            )

            return proposal

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error updating vendor proposal virus scan status",
                extra={
                    "error": str(e),
                    "proposal_id": str(proposal_id)
                },
                exc_info=True
            )
            raise

    async def soft_delete_proposal(
        self,
        db: AsyncSession,
        proposal_id: uuid.UUID
    ) -> Optional[VendorProposal]:
        """
        Soft delete a proposal (mark as deleted)

        Args:
            db: Database session
            proposal_id: Proposal ID

        Returns:
            Deleted proposal or None if not found
        """
        try:
            proposal = await self.get_proposal_by_id(db, proposal_id)

            if not proposal:
                return None

            proposal.deleted_at = datetime.utcnow()
            proposal.updated_at = datetime.utcnow()

            await db.commit()
            await db.refresh(proposal)

            logger.info(
                "Vendor proposal soft deleted",
                extra={
                    "proposal_id": str(proposal_id),
                    "original_filename": proposal.original_filename
                }
            )

            return proposal

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error soft deleting vendor proposal",
                extra={
                    "error": str(e),
                    "proposal_id": str(proposal_id)
                },
                exc_info=True
            )
            raise

    async def count_vendor_proposals(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        include_deleted: bool = False
    ) -> int:
        """
        Count proposals for a vendor

        Args:
            db: Database session
            vendor_id: Vendor ID
            include_deleted: Include soft-deleted proposals

        Returns:
            Number of proposals
        """
        try:
            query = select(func.count(VendorProposal.id)).where(
                VendorProposal.vendor_id == vendor_id
            )

            if not include_deleted:
                query = query.where(VendorProposal.deleted_at.is_(None))

            result = await db.execute(query)
            count = result.scalar()

            return count or 0

        except Exception as e:
            logger.error(
                "Error counting vendor proposals",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id)
                },
                exc_info=True
            )
            raise
