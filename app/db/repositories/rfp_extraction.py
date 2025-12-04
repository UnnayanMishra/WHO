"""
RFP Extraction Repository

Purpose:
    Database operations for RFP extractions at project level

Usage:
    from app.db.repositories.rfp_extraction import RFPExtractionRepository

    repo = RFPExtractionRepository()
    extraction = await repo.create_extraction(db, project_id)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
from datetime import datetime
import uuid
import logging
import json

from app.models.rfp_extraction import RFPExtraction, ExtractionStatus

logger = logging.getLogger("rfp_tool.repository.rfp_extraction")


class RFPExtractionRepository:
    """
    Repository for RFP extraction database operations
    """

    async def create_extraction(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> RFPExtraction:
        """
        Create a new extraction record for a project

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            Created extraction record
        """
        extraction = RFPExtraction(
            id=uuid.uuid4(),
            project_id=project_id,
            extraction_status=ExtractionStatus.PENDING.value
        )

        db.add(extraction)
        await db.commit()
        await db.refresh(extraction)

        logger.info(f"Created extraction record for project {project_id}")
        return extraction

    async def get_extraction_by_project_id(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> Optional[RFPExtraction]:
        """
        Get extraction by project ID

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            Extraction record or None
        """
        result = await db.execute(
            select(RFPExtraction).where(
                RFPExtraction.project_id == project_id
            )
        )
        return result.scalar_one_or_none()

    async def get_extraction_by_id(
        self,
        db: AsyncSession,
        extraction_id: uuid.UUID
    ) -> Optional[RFPExtraction]:
        """
        Get extraction by ID

        Args:
            db: Database session
            extraction_id: Extraction ID

        Returns:
            Extraction record or None
        """
        result = await db.execute(
            select(RFPExtraction).where(
                RFPExtraction.id == extraction_id
            )
        )
        return result.scalar_one_or_none()

    async def get_or_create_extraction(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> RFPExtraction:
        """
        Get existing extraction or create new one for project

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            Extraction record
        """
        extraction = await self.get_extraction_by_project_id(db, project_id)
        if extraction:
            return extraction
        return await self.create_extraction(db, project_id)

    async def update_extraction_status(
        self,
        db: AsyncSession,
        extraction_id: uuid.UUID,
        status: str,
        error: Optional[str] = None
    ) -> Optional[RFPExtraction]:
        """
        Update extraction status

        Args:
            db: Database session
            extraction_id: Extraction ID
            status: New status
            error: Error message (if failed)

        Returns:
            Updated extraction or None
        """
        extraction = await self.get_extraction_by_id(db, extraction_id)
        if not extraction:
            return None

        extraction.extraction_status = status
        if error:
            extraction.extraction_error = error
        if status == ExtractionStatus.COMPLETED.value:
            extraction.extracted_at = datetime.utcnow()

        await db.commit()
        await db.refresh(extraction)
        return extraction

    async def save_extraction_results(
        self,
        db: AsyncSession,
        extraction_id: uuid.UUID,
        extracted_data: dict,
        error: Optional[str] = None
    ) -> Optional[RFPExtraction]:
        """
        Save extraction results as JSON

        Args:
            db: Database session
            extraction_id: Extraction ID
            extracted_data: Dictionary with eligibility, evaluation, score criteria
            error: Error message if extraction failed

        Returns:
            Updated extraction or None
        """
        extraction = await self.get_extraction_by_id(db, extraction_id)
        if not extraction:
            return None

        extraction.extracted_data = json.dumps(extracted_data)

        if error:
            extraction.extraction_status = ExtractionStatus.FAILED.value
            extraction.extraction_error = error
        else:
            extraction.extraction_status = ExtractionStatus.COMPLETED.value
            extraction.extracted_at = datetime.utcnow()

        await db.commit()
        await db.refresh(extraction)

        logger.info(f"Saved extraction results for {extraction_id}")
        return extraction

    async def reset_for_retry(
        self,
        db: AsyncSession,
        project_id: uuid.UUID
    ) -> Optional[RFPExtraction]:
        """
        Reset extraction status for retry

        Args:
            db: Database session
            project_id: Project ID

        Returns:
            Reset extraction or None
        """
        extraction = await self.get_extraction_by_project_id(db, project_id)
        if not extraction:
            return None

        extraction.extraction_status = ExtractionStatus.PENDING.value
        extraction.extraction_error = None
        extraction.extracted_data = None
        extraction.extracted_at = None

        await db.commit()
        await db.refresh(extraction)

        logger.info(f"Reset extraction for project {project_id}")
        return extraction
