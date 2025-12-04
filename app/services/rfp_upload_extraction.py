"""
RFP Upload with Extraction Service

Purpose:
    Orchestrates the complete RFP document upload flow with extraction:
    1. Anti-virus check (placeholder)
    2. Upload document to storage
    3. Extract text content
    4. Call Azure OpenAI for criteria extraction
    5. Save extraction results

Usage:
    from app.services.rfp_upload_extraction import RFPUploadExtractionService

    service = RFPUploadExtractionService()
    result = await service.upload_and_extract(db, file, project_id, current_user)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import UploadFile
from typing import Optional
import logging
import uuid

from app.services.rfp_document import RFPDocumentService
from app.services.document_parser import DocumentParser
from app.services.rfp_extraction import get_extraction_service, ExtractionResult
from app.services.antivirus import get_antivirus_service
from app.db.repositories.rfp_extraction import RFPExtractionRepository
from app.db.repositories.rfp_document import RFPDocumentRepository
from app.models.user import User
from app.models.rfp_document import VirusScanStatus
from app.models.rfp_extraction import ExtractionStatus
from app.schemas.rfp_document import DocumentUploadResponse
from app.schemas.rfp_extraction import (
    DocumentUploadWithExtractionResponse,
    ExtractionResultSchema
)
from app.core.exceptions import BadRequestException

logger = logging.getLogger("rfp_tool.service.rfp_upload_extraction")


class RFPUploadExtractionService:
    """
    Service for RFP document upload with automatic extraction
    """

    def __init__(self):
        self.document_service = RFPDocumentService()
        self.document_parser = DocumentParser()
        self.extraction_service = get_extraction_service()
        self.antivirus_service = get_antivirus_service()
        self.extraction_repo = RFPExtractionRepository()
        self.document_repo = RFPDocumentRepository()

    async def upload_and_extract(
        self,
        db: AsyncSession,
        file: UploadFile,
        project_id: uuid.UUID,
        current_user: User
    ) -> DocumentUploadWithExtractionResponse:
        """
        Upload document and extract criteria

        Flow:
        1. Read file content
        2. Run anti-virus check
        3. Upload document using existing service
        4. Extract text from document
        5. Extract criteria using Azure OpenAI
        6. Save extraction results

        Args:
            db: Database session
            file: Uploaded file
            project_id: Project ID
            current_user: Current user

        Returns:
            DocumentUploadWithExtractionResponse with document and extraction info
        """
        # Read file content once
        file_content = await file.read()
        await file.seek(0)  # Reset for later use

        logger.info(
            f"Starting upload and extraction for {file.filename}",
            extra={
                "project_id": str(project_id),
                "filename": file.filename,
                "size": len(file_content)
            }
        )

        # Step 1: Anti-virus check
        av_result = await self.antivirus_service.scan_file(file_content, file.filename)

        if not av_result.is_clean:
            raise BadRequestException(
                "File has not passed anti-virus check, file cannot be uploaded. "
                "Upload another file."
            )

        # Step 2: Upload document using existing service
        # Reset file position for upload
        await file.seek(0)
        upload_response = await self.document_service.upload_document(
            db=db,
            file=file,
            project_id=project_id,
            current_user=current_user
        )

        # Update virus scan status to CLEAN (passed placeholder check)
        await self.document_repo.update_virus_scan_status(
            db=db,
            document_id=upload_response.id,
            status=VirusScanStatus.CLEAN.value,
            result="Passed anti-virus check"
        )

        # Step 3: Create extraction record
        extraction = await self.extraction_repo.create_extraction(
            db=db,
            document_id=upload_response.id
        )

        # Update extraction status to PROCESSING
        await self.extraction_repo.update_extraction_status(
            db=db,
            extraction_id=extraction.id,
            status=ExtractionStatus.PROCESSING.value
        )

        # Step 4: Extract text from document
        try:
            document_text = await self.document_parser.extract_text(
                file_data=file_content,
                content_type=upload_response.content_type,
                filename=file.filename
            )

            logger.info(
                f"Extracted {len(document_text)} characters from document",
                extra={"document_id": str(upload_response.id)}
            )

        except Exception as e:
            logger.error(f"Text extraction failed: {e}")
            await self.extraction_repo.save_extraction_results(
                db=db,
                extraction_id=extraction.id,
                eligibility_criteria=None,
                evaluation_criteria=None,
                score_criteria=None,
                error=f"Failed to extract text from document: {str(e)}"
            )

            return self._build_response(upload_response, extraction, error=str(e))

        # Step 5: Extract criteria using Azure OpenAI
        try:
            criteria_result = await self.extraction_service.extract_criteria(document_text)

            if not criteria_result.is_successful:
                await self.extraction_repo.save_extraction_results(
                    db=db,
                    extraction_id=extraction.id,
                    eligibility_criteria=None,
                    evaluation_criteria=None,
                    score_criteria=None,
                    error=criteria_result.error
                )
                return self._build_response(upload_response, extraction, error=criteria_result.error)

            # Step 6: Save extraction results
            updated_extraction = await self.extraction_repo.save_extraction_results(
                db=db,
                extraction_id=extraction.id,
                eligibility_criteria=criteria_result.eligibility_criteria,
                evaluation_criteria=criteria_result.evaluation_criteria,
                score_criteria=criteria_result.score_criteria
            )

            logger.info(
                "Extraction completed successfully",
                extra={
                    "document_id": str(upload_response.id),
                    "extraction_id": str(extraction.id),
                    "has_eligibility": bool(criteria_result.eligibility_criteria),
                    "has_evaluation": bool(criteria_result.evaluation_criteria),
                    "has_score": bool(criteria_result.score_criteria)
                }
            )

            return self._build_response(upload_response, updated_extraction)

        except Exception as e:
            logger.error(f"Criteria extraction failed: {e}")
            await self.extraction_repo.save_extraction_results(
                db=db,
                extraction_id=extraction.id,
                eligibility_criteria=None,
                evaluation_criteria=None,
                score_criteria=None,
                error=f"Failed to extract criteria: {str(e)}"
            )

            return self._build_response(upload_response, extraction, error=str(e))

    def _build_response(
        self,
        upload_response: DocumentUploadResponse,
        extraction,
        error: Optional[str] = None
    ) -> DocumentUploadWithExtractionResponse:
        """Build the combined upload and extraction response"""

        extraction_schema = ExtractionResultSchema(
            eligibility_criteria=extraction.eligibility_criteria,
            evaluation_criteria=extraction.evaluation_criteria,
            score_criteria=extraction.score_criteria,
            extraction_status=extraction.extraction_status,
            extraction_error=extraction.extraction_error or error,
            extracted_at=extraction.extracted_at
        )

        return DocumentUploadWithExtractionResponse(
            id=upload_response.id,
            project_id=upload_response.project_id,
            original_filename=upload_response.original_filename,
            file_size_bytes=upload_response.file_size_bytes,
            file_size_mb=upload_response.file_size_mb,
            content_type=upload_response.content_type,
            virus_scan_status=VirusScanStatus.CLEAN.value,
            uploaded_at=upload_response.uploaded_at,
            message=upload_response.message,
            extraction=extraction_schema
        )


# Singleton instance
_service: Optional[RFPUploadExtractionService] = None


def get_upload_extraction_service() -> RFPUploadExtractionService:
    """Get the upload extraction service instance"""
    global _service
    if _service is None:
        _service = RFPUploadExtractionService()
    return _service
