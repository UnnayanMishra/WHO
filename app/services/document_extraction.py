"""
Document Extraction Service for RFP Evaluation Tool

Purpose:
    Extracts text content from DOCX documents for AI analysis

    Supports:
    - DOCX text extraction using python-docx
    - Azure Blob Storage integration
    - Local storage fallback for development
    - Error handling for corrupted files

AI Context:
    This service downloads documents from storage and extracts plain text
    for eligibility criteria extraction and proposal evaluation.
    Used by eligibility AI service for document analysis.

Business Rules:
    - Only DOCX format supported initially (per user requirements)
    - Documents must have CLEAN virus scan status
    - Extracts paragraphs and table text
    - Preserves basic formatting (line breaks)

Usage:
    from app.services.document_extraction import DocumentExtractionService

    service = DocumentExtractionService(storage_service, db)
    text = await service.extract_text_from_rfp_document(document_id)
"""

import logging
import tempfile
import os
import asyncio
from typing import Optional
from docx import Document
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph

from app.services.azure_storage import AzureStorageService
from app.models.rfp_document import RFPDocument, VirusScanStatus
from app.models.vendor_proposal import VendorProposal

logger = logging.getLogger(__name__)


class DocumentExtractionError(Exception):
    """Raised when document extraction fails"""
    pass


class DocumentExtractionService:
    """
    Service for extracting text content from DOCX documents

    Handles downloading from storage and parsing document structure.

    Methods:
        - extract_text_from_rfp_document: Extract from RFP document by ID
        - extract_text_from_vendor_proposal: Extract from vendor proposal by ID
        - extract_text_from_docx_file: Extract from file path (internal)
        - download_and_extract: Download from storage and extract (internal)
    """

    def __init__(
        self,
        storage_service: AzureStorageService,
        db
    ):
        """
        Initialize document extraction service

        Args:
            storage_service: Azure storage service instance
            db: Database session
        """
        self.storage_service = storage_service
        self.db = db

    async def extract_text_from_rfp_document(
        self,
        document: RFPDocument
    ) -> str:
        """
        Extract text content from RFP document

        Args:
            document: RFPDocument model instance

        Returns:
            str: Extracted text content

        Raises:
            DocumentExtractionError: If extraction fails
        """
        # Validate document status
        if document.virus_scan_status != VirusScanStatus.CLEAN.value:
            raise DocumentExtractionError(
                f"Document {document.id} has not passed virus scan. "
                f"Status: {document.virus_scan_status}"
            )

        # Validate file type
        if not document.original_filename.lower().endswith('.docx'):
            raise DocumentExtractionError(
                f"Document {document.id} is not a DOCX file. "
                f"Filename: {document.original_filename}"
            )

        # Download and extract
        try:
            return await self._download_and_extract(
                container_name=document.azure_container_name,
                stored_filename=document.stored_filename,
                original_filename=document.original_filename
            )
        except Exception as e:
            logger.error(
                f"Failed to extract text from RFP document {document.id}",
                extra={
                    "document_id": str(document.id),
                    "original_filename": document.original_filename,
                    "error": str(e)
                }
            )
            raise DocumentExtractionError(
                f"Failed to extract text from document: {str(e)}"
            )

    async def extract_text_from_vendor_proposal(
        self,
        proposal: VendorProposal
    ) -> str:
        """
        Extract text content from vendor proposal document

        Args:
            proposal: VendorProposal model instance

        Returns:
            str: Extracted text content

        Raises:
            DocumentExtractionError: If extraction fails
        """
        # Validate document status
        if proposal.virus_scan_status != VirusScanStatus.CLEAN.value:
            raise DocumentExtractionError(
                f"Proposal {proposal.id} has not passed virus scan. "
                f"Status: {proposal.virus_scan_status}"
            )

        # Validate file type
        if not proposal.original_filename.lower().endswith('.docx'):
            raise DocumentExtractionError(
                f"Proposal {proposal.id} is not a DOCX file. "
                f"Filename: {proposal.original_filename}"
            )

        # Download and extract
        try:
            return await self._download_and_extract(
                container_name=proposal.azure_container_name,
                stored_filename=proposal.stored_filename,
                original_filename=proposal.original_filename
            )
        except Exception as e:
            logger.error(
                f"Failed to extract text from vendor proposal {proposal.id}",
                extra={
                    "proposal_id": str(proposal.id),
                    "original_filename": proposal.original_filename,
                    "error": str(e)
                }
            )
            raise DocumentExtractionError(
                f"Failed to extract text from proposal: {str(e)}"
            )

    async def _download_and_extract(
        self,
        container_name: str,
        stored_filename: str,
        original_filename: str
    ) -> str:
        """
        Download document from storage and extract text

        Args:
            container_name: Azure container or local directory
            stored_filename: Unique stored filename
            original_filename: Original upload filename (for error messages)

        Returns:
            str: Extracted text content

        Raises:
            DocumentExtractionError: If download or extraction fails
        """
        # Create temporary file for download
        with tempfile.NamedTemporaryFile(
            suffix='.docx',
            delete=False
        ) as temp_file:
            temp_path = temp_file.name

        try:
            # Download from storage
            logger.info(
                f"Downloading document from storage",
                extra={
                    "container": container_name,
                    "stored_filename": stored_filename
                }
            )

            # Download from Azure Storage (returns bytes)
            file_data = await self.storage_service.download_file(
                stored_filename=stored_filename,
                container_name=container_name
            )
            # Write bytes to temp file (non-blocking)
            await asyncio.to_thread(
                lambda: open(temp_path, 'wb').write(file_data)
            )

            # Extract text from downloaded file (non-blocking)
            text = await asyncio.to_thread(
                self._extract_text_from_docx_file,
                temp_path
            )

            logger.info(
                f"Successfully extracted text from document",
                extra={
                    "original_filename": original_filename,
                    "text_length": len(text)
                }
            )

            return text

        finally:
            # Clean up temporary file
            if os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except Exception as e:
                    logger.warning(
                        f"Failed to delete temporary file: {temp_path}",
                        extra={"error": str(e)}
                    )

    def _extract_text_from_docx_file(self, file_path: str) -> str:
        """
        Extract text content from DOCX file

        Extracts text from:
        - Paragraphs
        - Tables (cells)
        - Preserves basic structure with line breaks

        Args:
            file_path: Path to DOCX file

        Returns:
            str: Extracted text content

        Raises:
            DocumentExtractionError: If file is corrupted or invalid
        """
        try:
            # Open DOCX document
            doc = Document(file_path)

            # Extract text from document body
            # Need to iterate over body in order to preserve document structure
            text_parts = []

            for element in doc.element.body:
                if isinstance(element, CT_P):
                    # Paragraph
                    paragraph = Paragraph(element, doc)
                    if paragraph.text.strip():
                        text_parts.append(paragraph.text.strip())

                elif isinstance(element, CT_Tbl):
                    # Table
                    table = Table(element, doc)
                    table_text = self._extract_table_text(table)
                    if table_text:
                        text_parts.append(table_text)

            # Join with double line breaks for readability
            extracted_text = '\n\n'.join(text_parts)

            if not extracted_text.strip():
                raise DocumentExtractionError(
                    "Document appears to be empty (no text content found)"
                )

            return extracted_text

        except Exception as e:
            if isinstance(e, DocumentExtractionError):
                raise
            logger.error(
                f"Failed to parse DOCX file",
                extra={"file_path": file_path, "error": str(e)}
            )
            raise DocumentExtractionError(
                f"Failed to parse DOCX file: {str(e)}"
            )

    def _extract_table_text(self, table: Table) -> str:
        """
        Extract text from table

        Args:
            table: python-docx Table object

        Returns:
            str: Table text with rows separated by line breaks
        """
        table_text = []

        for row in table.rows:
            row_text = []
            for cell in row.cells:
                cell_text = cell.text.strip()
                if cell_text:
                    row_text.append(cell_text)

            if row_text:
                # Join cells with tab separator
                table_text.append('\t'.join(row_text))

        return '\n'.join(table_text)
