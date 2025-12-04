"""
Document Parser Service

Purpose:
    Extract text content from various document formats for RFP extraction

    Supported formats:
    - PDF (.pdf) - using PyMuPDF
    - Word (.doc, .docx) - using python-docx
    - Excel (.xls, .xlsx) - using openpyxl
    - Text (.txt) - direct read
    - PowerPoint (.ppt, .pptx) - using python-pptx

Usage:
    from app.services.document_parser import DocumentParser

    parser = DocumentParser()
    text = await parser.extract_text(file_path, content_type)
"""

import logging
from pathlib import Path
from typing import Optional
import io

logger = logging.getLogger("rfp_tool.document_parser")


class DocumentParser:
    """
    Document text extraction service

    Extracts plain text from various document formats for
    further processing by Azure OpenAI.
    """

    # Supported MIME types
    SUPPORTED_TYPES = {
        "application/pdf": "pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
        "application/msword": "doc",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
        "application/vnd.ms-excel": "xls",
        "text/plain": "txt",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
        "application/vnd.ms-powerpoint": "ppt",
    }

    async def extract_text(
        self,
        file_data: bytes,
        content_type: str,
        filename: Optional[str] = None
    ) -> str:
        """
        Extract text from document bytes

        Args:
            file_data: Raw file bytes
            content_type: MIME type of the file
            filename: Original filename (for extension detection)

        Returns:
            Extracted text content

        Raises:
            ValueError: If file type is not supported
            Exception: If extraction fails
        """
        file_type = self.SUPPORTED_TYPES.get(content_type)

        # Fallback to extension detection
        if not file_type and filename:
            ext = Path(filename).suffix.lower()
            ext_map = {
                ".pdf": "pdf",
                ".docx": "docx",
                ".doc": "doc",
                ".xlsx": "xlsx",
                ".xls": "xls",
                ".txt": "txt",
                ".pptx": "pptx",
                ".ppt": "ppt",
            }
            file_type = ext_map.get(ext)

        if not file_type:
            raise ValueError(f"Unsupported file type: {content_type}")

        logger.info(f"Extracting text from {file_type} file")

        try:
            if file_type == "pdf":
                return await self._extract_pdf(file_data)
            elif file_type in ["docx", "doc"]:
                return await self._extract_word(file_data)
            elif file_type in ["xlsx", "xls"]:
                return await self._extract_excel(file_data)
            elif file_type == "txt":
                return await self._extract_text(file_data)
            elif file_type in ["pptx", "ppt"]:
                return await self._extract_powerpoint(file_data)
            else:
                raise ValueError(f"Unsupported file type: {file_type}")

        except Exception as e:
            logger.error(f"Text extraction failed: {str(e)}")
            raise

    async def _extract_pdf(self, file_data: bytes) -> str:
        """Extract text from PDF using PyMuPDF"""
        import fitz  # PyMuPDF

        text_parts = []

        try:
            # Open PDF from bytes
            doc = fitz.open(stream=file_data, filetype="pdf")

            for page_num in range(len(doc)):
                page = doc[page_num]
                text = page.get_text()
                if text.strip():
                    text_parts.append(f"--- Page {page_num + 1} ---\n{text}")

            doc.close()

            full_text = "\n\n".join(text_parts)
            logger.debug(f"Extracted {len(full_text)} characters from PDF")
            return full_text

        except Exception as e:
            logger.error(f"PDF extraction error: {e}")
            raise

    async def _extract_word(self, file_data: bytes) -> str:
        """Extract text from Word document"""
        from docx import Document

        text_parts = []

        try:
            # Load document from bytes
            doc = Document(io.BytesIO(file_data))

            for para in doc.paragraphs:
                if para.text.strip():
                    text_parts.append(para.text)

            # Also extract from tables
            for table in doc.tables:
                for row in table.rows:
                    row_text = []
                    for cell in row.cells:
                        if cell.text.strip():
                            row_text.append(cell.text.strip())
                    if row_text:
                        text_parts.append(" | ".join(row_text))

            full_text = "\n".join(text_parts)
            logger.debug(f"Extracted {len(full_text)} characters from Word")
            return full_text

        except Exception as e:
            logger.error(f"Word extraction error: {e}")
            raise

    async def _extract_excel(self, file_data: bytes) -> str:
        """Extract text from Excel spreadsheet"""
        from openpyxl import load_workbook

        text_parts = []

        try:
            # Load workbook from bytes
            wb = load_workbook(io.BytesIO(file_data), data_only=True)

            for sheet_name in wb.sheetnames:
                sheet = wb[sheet_name]
                text_parts.append(f"--- Sheet: {sheet_name} ---")

                for row in sheet.iter_rows(values_only=True):
                    row_values = []
                    for cell in row:
                        if cell is not None:
                            row_values.append(str(cell))
                    if row_values:
                        text_parts.append(" | ".join(row_values))

            wb.close()

            full_text = "\n".join(text_parts)
            logger.debug(f"Extracted {len(full_text)} characters from Excel")
            return full_text

        except Exception as e:
            logger.error(f"Excel extraction error: {e}")
            raise

    async def _extract_text(self, file_data: bytes) -> str:
        """Extract text from plain text file"""
        try:
            # Try UTF-8 first, then fallback to latin-1
            try:
                text = file_data.decode("utf-8")
            except UnicodeDecodeError:
                text = file_data.decode("latin-1")

            logger.debug(f"Extracted {len(text)} characters from text file")
            return text

        except Exception as e:
            logger.error(f"Text file extraction error: {e}")
            raise

    async def _extract_powerpoint(self, file_data: bytes) -> str:
        """Extract text from PowerPoint presentation"""
        from pptx import Presentation

        text_parts = []

        try:
            # Load presentation from bytes
            prs = Presentation(io.BytesIO(file_data))

            for slide_num, slide in enumerate(prs.slides, 1):
                slide_text = []

                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text.strip():
                        slide_text.append(shape.text)

                if slide_text:
                    text_parts.append(f"--- Slide {slide_num} ---")
                    text_parts.extend(slide_text)

            full_text = "\n".join(text_parts)
            logger.debug(f"Extracted {len(full_text)} characters from PowerPoint")
            return full_text

        except Exception as e:
            logger.error(f"PowerPoint extraction error: {e}")
            raise

    def is_supported(self, content_type: str, filename: Optional[str] = None) -> bool:
        """
        Check if file type is supported for extraction

        Args:
            content_type: MIME type
            filename: Optional filename for extension detection

        Returns:
            True if supported
        """
        if content_type in self.SUPPORTED_TYPES:
            return True

        if filename:
            ext = Path(filename).suffix.lower()
            return ext in [".pdf", ".docx", ".doc", ".xlsx", ".xls", ".txt", ".pptx", ".ppt"]

        return False
