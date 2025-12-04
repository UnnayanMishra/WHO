"""
RFP Extraction Service

Purpose:
    Extract eligibility, evaluation, and score criteria from RFP documents
    using Azure OpenAI GPT-4.1-mini

Usage:
    from app.services.rfp_extraction import RFPExtractionService

    service = RFPExtractionService()
    result = await service.extract_criteria(document_text)
"""

import logging
import json
from typing import Optional
from datetime import datetime
from openai import AsyncAzureOpenAI

from app.core.config import settings
from app.prompts import load_prompt, get_extraction_prompt
from app.models.rfp_extraction import ExtractionStatus

logger = logging.getLogger("rfp_tool.rfp_extraction")


class ExtractionResult:
    """Result of RFP criteria extraction"""

    def __init__(
        self,
        eligibility_criteria: Optional[str] = None,
        evaluation_criteria: Optional[str] = None,
        score_criteria: Optional[str] = None,
        error: Optional[str] = None
    ):
        self.eligibility_criteria = eligibility_criteria
        self.evaluation_criteria = evaluation_criteria
        self.score_criteria = score_criteria
        self.error = error

    @property
    def is_successful(self) -> bool:
        """Check if extraction was successful"""
        return self.error is None and (
            self.eligibility_criteria or
            self.evaluation_criteria or
            self.score_criteria
        )

    @property
    def has_criteria(self) -> bool:
        """Check if any criteria were extracted"""
        return bool(
            self.eligibility_criteria and self.eligibility_criteria != "NO_CRITERIA_FOUND" or
            self.evaluation_criteria and self.evaluation_criteria != "NO_CRITERIA_FOUND" or
            self.score_criteria and self.score_criteria != "NO_CRITERIA_FOUND"
        )


class RFPExtractionService:
    """
    Service for extracting criteria from RFP documents

    Uses Azure OpenAI GPT-4.1-mini to analyze document text
    and extract structured criteria.
    """

    def __init__(self):
        """Initialize Azure OpenAI client"""
        self.client = AsyncAzureOpenAI(
            api_key=settings.AZURE_OPENAI_API_KEY,
            api_version=settings.AZURE_OPENAI_API_VERSION,
            azure_endpoint=settings.AZURE_OPENAI_ENDPOINT
        )
        self.model = settings.AZURE_OPENAI_DEPLOYMENT_GPT4
        logger.info(f"RFP Extraction Service initialized with model: {self.model}")

    async def extract_criteria(self, document_text: str) -> ExtractionResult:
        """
        Extract all criteria from document text

        Args:
            document_text: Extracted text from RFP document

        Returns:
            ExtractionResult with extracted criteria or error
        """
        if not document_text or not document_text.strip():
            return ExtractionResult(error="Document text is empty")

        logger.info(f"Extracting criteria from document ({len(document_text)} chars)")

        try:
            # Extract all criteria types in parallel for better performance
            import asyncio
            eligibility, evaluation, score = await asyncio.gather(
                self._extract_eligibility(document_text),
                self._extract_evaluation(document_text),
                self._extract_score(document_text)
            )

            result = ExtractionResult(
                eligibility_criteria=eligibility,
                evaluation_criteria=evaluation,
                score_criteria=score
            )

            if not result.has_criteria:
                result.error = (
                    "Could not extract required criteria from the document. "
                    "Please upload a relevant RFP document containing eligibility, "
                    "evaluation, and scoring criteria."
                )

            logger.info(f"Extraction completed. Has criteria: {result.has_criteria}")
            return result

        except Exception as e:
            logger.error(f"Extraction failed: {str(e)}")
            return ExtractionResult(
                error=f"Extraction failed: {str(e)}"
            )

    async def _extract_eligibility(self, document_text: str) -> Optional[str]:
        """Extract eligibility criteria"""
        try:
            prompt = get_extraction_prompt("eligibility_criteria", document_text)
            response = await self._call_openai(prompt)
            return response if response != "NO_CRITERIA_FOUND" else None
        except Exception as e:
            logger.error(f"Eligibility extraction error: {e}")
            return None

    async def _extract_evaluation(self, document_text: str) -> Optional[str]:
        """Extract evaluation criteria (returns JSON string)"""
        try:
            prompt = get_extraction_prompt("evaluation_criteria", document_text)
            response = await self._call_openai(prompt)

            if response == "NO_CRITERIA_FOUND":
                return None

            # Validate JSON response
            try:
                json.loads(response)
                return response
            except json.JSONDecodeError:
                # Try to extract JSON from response
                if "[" in response and "]" in response:
                    start = response.find("[")
                    end = response.rfind("]") + 1
                    json_str = response[start:end]
                    json.loads(json_str)  # Validate
                    return json_str
                return response

        except Exception as e:
            logger.error(f"Evaluation extraction error: {e}")
            return None

    async def _extract_score(self, document_text: str) -> Optional[str]:
        """Extract scoring criteria"""
        try:
            prompt = get_extraction_prompt("score_criteria", document_text)
            response = await self._call_openai(prompt)
            return response if response != "NO_CRITERIA_FOUND" else None
        except Exception as e:
            logger.error(f"Score extraction error: {e}")
            return None

    async def _call_openai(self, prompt: str) -> str:
        """
        Call Azure OpenAI API

        Args:
            prompt: The complete prompt to send

        Returns:
            Model response text
        """
        # Truncate very long documents to fit token limits
        max_chars = 100000  # ~25k tokens approximately
        if len(prompt) > max_chars:
            logger.warning(f"Truncating prompt from {len(prompt)} to {max_chars} chars")
            prompt = prompt[:max_chars]

        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "system",
                    "content": "You are an expert RFP analyst. Extract information accurately and completely."
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.1,  # Low temperature for consistent extraction
            max_tokens=4000
        )

        return response.choices[0].message.content.strip()

    async def extract_single_criterion(
        self,
        document_text: str,
        criterion_type: str
    ) -> Optional[str]:
        """
        Extract a single type of criteria

        Args:
            document_text: Extracted text from document
            criterion_type: Type of criteria (eligibility, evaluation, score)

        Returns:
            Extracted criteria or None
        """
        if criterion_type == "eligibility":
            return await self._extract_eligibility(document_text)
        elif criterion_type == "evaluation":
            return await self._extract_evaluation(document_text)
        elif criterion_type == "score":
            return await self._extract_score(document_text)
        else:
            raise ValueError(f"Unknown criterion type: {criterion_type}")


# Singleton instance
_extraction_service: Optional[RFPExtractionService] = None


def get_extraction_service() -> RFPExtractionService:
    """
    Get the RFP extraction service instance

    Returns:
        RFPExtractionService singleton
    """
    global _extraction_service
    if _extraction_service is None:
        _extraction_service = RFPExtractionService()
    return _extraction_service
