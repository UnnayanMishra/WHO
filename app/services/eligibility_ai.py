"""
Eligibility AI Service for RFP Evaluation Tool

Purpose:
    AI-powered eligibility criteria extraction and proposal evaluation

    Uses Azure OpenAI to:
    1. Extract eligibility criteria from RFP documents
    2. Evaluate vendor proposals against criteria
    3. Provide structured pass/fail results with reasoning

AI Context:
    This is the core intelligence layer for automated eligibility testing.
    Uses GPT-4 for accurate extraction and evaluation.
    All prompts are carefully engineered for consistent JSON responses.

Business Rules:
    - Extraction: Identifies mandatory vs optional requirements
    - Evaluation: Binary pass/fail per criterion with confidence scoring
    - Error handling: Retries on API failures, structured error messages

Usage:
    from app.services.eligibility_ai import EligibilityAIService

    service = EligibilityAIService(config)
    criteria = await service.extract_eligibility_criteria(rfp_text)
    results = await service.evaluate_proposal_eligibility(proposal_text, criteria)
"""

import logging
import json
from typing import List, Dict, Any
from openai import AsyncAzureOpenAI
from pydantic import BaseModel, Field

from app.core.config import Settings

logger = logging.getLogger(__name__)


# ============================================================================
# Response Models for Structured Outputs
# ============================================================================

class ExtractedCriterion(BaseModel):
    """Model for AI-extracted eligibility criterion"""
    criterion_text: str = Field(
        ...,
        description="Clear statement of the eligibility requirement"
    )
    is_mandatory: bool = Field(
        ...,
        description="True if this is a mandatory requirement, False if preferred/optional"
    )


class CriteriaExtractionResult(BaseModel):
    """Model for complete criteria extraction result"""
    criteria: List[ExtractedCriterion] = Field(
        ...,
        description="List of extracted eligibility criteria"
    )


class CriterionEvaluationResult(BaseModel):
    """Model for single criterion evaluation result"""
    criterion_id: str = Field(
        ...,
        description="UUID of the criterion being evaluated"
    )
    passed: bool = Field(
        ...,
        description="Whether the proposal passes this criterion"
    )
    reasoning: str = Field(
        ...,
        description="Explanation of why criterion passed or failed"
    )
    confidence: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="AI confidence in the decision (0.0 to 1.0)"
    )


class ProposalEvaluationResult(BaseModel):
    """Model for complete proposal evaluation result"""
    results: List[CriterionEvaluationResult] = Field(
        ...,
        description="Evaluation results for each criterion"
    )


# ============================================================================
# AI Service
# ============================================================================

class EligibilityAIError(Exception):
    """Raised when AI service encounters an error"""
    pass


class EligibilityAIService:
    """
    Service for AI-powered eligibility criteria extraction and evaluation

    Uses Azure OpenAI GPT-4 for:
    - Extracting structured eligibility criteria from RFP text
    - Evaluating vendor proposals against criteria
    - Providing confidence-scored pass/fail decisions

    Methods:
        - extract_eligibility_criteria: Extract criteria from RFP document text
        - evaluate_proposal_eligibility: Evaluate proposal against criteria
    """

    def __init__(self, settings: Settings):
        """
        Initialize eligibility AI service with Azure OpenAI client

        Args:
            settings: Application settings with Azure OpenAI configuration
        """
        self.settings = settings

        # Initialize Azure OpenAI client
        self.client = AsyncAzureOpenAI(
            api_key=settings.AZURE_OPENAI_API_KEY,
            api_version=settings.AZURE_OPENAI_API_VERSION,
            azure_endpoint=settings.AZURE_OPENAI_ENDPOINT
        )

        # Use GPT-4 for eligibility analysis (more accurate than GPT-3.5)
        self.deployment = settings.AZURE_OPENAI_DEPLOYMENT_GPT4
        self.max_retries = 3

    async def extract_eligibility_criteria(
        self,
        rfp_text: str
    ) -> List[ExtractedCriterion]:
        """
        Extract eligibility criteria from RFP document text using AI

        Analyzes RFP content and extracts structured eligibility requirements.
        Identifies mandatory vs optional/preferred criteria.

        Args:
            rfp_text: Full text content of RFP document(s)

        Returns:
            List of extracted eligibility criteria

        Raises:
            EligibilityAIError: If extraction fails after retries
        """
        if not rfp_text or not rfp_text.strip():
            raise EligibilityAIError("RFP text is empty")

        # Build extraction prompt
        system_prompt = self._build_extraction_system_prompt()
        user_prompt = self._build_extraction_user_prompt(rfp_text)

        # Call Azure OpenAI with retry logic
        for attempt in range(self.max_retries):
            try:
                logger.info(
                    f"Extracting eligibility criteria (attempt {attempt + 1}/{self.max_retries})"
                )

                response = await self.client.chat.completions.create(
                    model=self.deployment,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=0.3,  # Lower temperature for more consistent extraction
                    response_format={"type": "json_object"}  # Ensure JSON response
                )

                # Parse response
                response_text = response.choices[0].message.content
                parsed_result = json.loads(response_text)

                # Validate with Pydantic
                result = CriteriaExtractionResult(**parsed_result)

                logger.info(
                    f"Successfully extracted {len(result.criteria)} eligibility criteria"
                )

                return result.criteria

            except json.JSONDecodeError as e:
                logger.error(
                    f"Failed to parse AI response as JSON (attempt {attempt + 1})",
                    extra={"error": str(e), "response": response_text}
                )
                if attempt == self.max_retries - 1:
                    raise EligibilityAIError(
                        f"AI returned invalid JSON after {self.max_retries} attempts"
                    )

            except Exception as e:
                logger.error(
                    f"AI extraction failed (attempt {attempt + 1})",
                    extra={"error": str(e)}
                )
                if attempt == self.max_retries - 1:
                    raise EligibilityAIError(
                        f"Failed to extract criteria: {str(e)}"
                    )

        raise EligibilityAIError(
            f"Failed to extract criteria after {self.max_retries} attempts"
        )

    async def evaluate_proposal_eligibility(
        self,
        proposal_text: str,
        criteria: List[Dict[str, Any]]  # List of {id, criterion_text, is_mandatory}
    ) -> List[CriterionEvaluationResult]:
        """
        Evaluate vendor proposal against eligibility criteria using AI

        Analyzes proposal content and determines pass/fail for each criterion.
        Provides reasoning and confidence score for each decision.

        Args:
            proposal_text: Full text content of vendor proposal document(s)
            criteria: List of eligibility criteria dicts with id, criterion_text, is_mandatory

        Returns:
            List of evaluation results (one per criterion)

        Raises:
            EligibilityAIError: If evaluation fails after retries
        """
        if not proposal_text or not proposal_text.strip():
            raise EligibilityAIError("Proposal text is empty")

        if not criteria:
            raise EligibilityAIError("No criteria provided for evaluation")

        # Build evaluation prompt
        system_prompt = self._build_evaluation_system_prompt()
        user_prompt = self._build_evaluation_user_prompt(proposal_text, criteria)

        # Call Azure OpenAI with retry logic
        for attempt in range(self.max_retries):
            try:
                logger.info(
                    f"Evaluating proposal against {len(criteria)} criteria "
                    f"(attempt {attempt + 1}/{self.max_retries})"
                )

                response = await self.client.chat.completions.create(
                    model=self.deployment,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=0.2,  # Very low temperature for consistent evaluation
                    response_format={"type": "json_object"}
                )

                # Parse response
                response_text = response.choices[0].message.content
                parsed_result = json.loads(response_text)

                # Validate with Pydantic
                result = ProposalEvaluationResult(**parsed_result)

                logger.info(
                    f"Successfully evaluated proposal",
                    extra={
                        "total_criteria": len(result.results),
                        "passed": sum(1 for r in result.results if r.passed),
                        "failed": sum(1 for r in result.results if not r.passed)
                    }
                )

                return result.results

            except json.JSONDecodeError as e:
                logger.error(
                    f"Failed to parse AI response as JSON (attempt {attempt + 1})",
                    extra={"error": str(e), "response": response_text}
                )
                if attempt == self.max_retries - 1:
                    raise EligibilityAIError(
                        f"AI returned invalid JSON after {self.max_retries} attempts"
                    )

            except Exception as e:
                logger.error(
                    f"AI evaluation failed (attempt {attempt + 1})",
                    extra={"error": str(e)}
                )
                if attempt == self.max_retries - 1:
                    raise EligibilityAIError(
                        f"Failed to evaluate proposal: {str(e)}"
                    )

        raise EligibilityAIError(
            f"Failed to evaluate proposal after {self.max_retries} attempts"
        )

    # ========================================================================
    # Prompt Templates
    # ========================================================================

    def _build_extraction_system_prompt(self) -> str:
        """Build system prompt for criteria extraction"""
        return """You are an expert analyst specializing in RFP (Request for Proposal) evaluation.

Your task is to extract eligibility criteria from RFP documents. Eligibility criteria are the basic requirements that vendors MUST meet to be considered for the RFP. These are different from evaluation criteria (which score/rank qualified vendors).

Focus on extracting:
- Mandatory requirements (must-have qualifications, certifications, experience)
- Technical prerequisites (system requirements, compatibility needs)
- Legal/compliance requirements (licenses, registrations, insurance)
- Business qualifications (years in business, financial stability)
- Geographic requirements (location, coverage area)

Do NOT extract:
- Evaluation/scoring criteria (nice-to-have features, preferences)
- Proposal submission instructions
- Project timelines or milestones
- Pricing/budget information

For each criterion:
- Write clear, specific requirement statements
- Mark as mandatory (true) if explicitly required or if failure to meet would disqualify vendor
- Mark as optional (false) if it's a preference or "nice-to-have"

Return your analysis as JSON matching this exact structure:
{
  "criteria": [
    {
      "criterion_text": "Clear statement of the requirement",
      "is_mandatory": true
    }
  ]
}"""

    def _build_extraction_user_prompt(self, rfp_text: str) -> str:
        """Build user prompt for criteria extraction"""
        # Truncate if too long (GPT-4 context limit)
        max_chars = 20000
        if len(rfp_text) > max_chars:
            rfp_text = rfp_text[:max_chars] + "\n\n[Document truncated due to length...]"

        return f"""Analyze this RFP document and extract all eligibility criteria:

RFP Document:
{rfp_text}

Extract all eligibility requirements as structured JSON. Focus on what vendors must have/meet to be considered eligible, not on evaluation factors."""

    def _build_evaluation_system_prompt(self) -> str:
        """Build system prompt for proposal evaluation"""
        return """You are an expert evaluator for RFP vendor proposals.

Your task is to evaluate whether a vendor's proposal meets specific eligibility criteria. For each criterion, you must:

1. Carefully read the vendor's proposal
2. Determine if the proposal demonstrates they meet the criterion
3. Provide clear reasoning for your decision
4. Assign a confidence score (0.0 to 1.0)

Evaluation Guidelines:
- PASS if proposal explicitly states they meet the requirement OR provides clear evidence
- FAIL if proposal does not mention the requirement OR provides insufficient evidence
- Be objective and evidence-based
- Quote specific sections from the proposal in your reasoning when possible
- High confidence (0.8-1.0): Direct, explicit statements in proposal
- Medium confidence (0.5-0.79): Reasonable inference from proposal content
- Low confidence (0.0-0.49): Ambiguous or missing information

Return your evaluation as JSON matching this exact structure:
{
  "results": [
    {
      "criterion_id": "UUID of the criterion",
      "passed": true,
      "reasoning": "Detailed explanation with evidence from proposal",
      "confidence": 0.95
    }
  ]
}"""

    def _build_evaluation_user_prompt(
        self,
        proposal_text: str,
        criteria: List[Dict[str, Any]]
    ) -> str:
        """Build user prompt for proposal evaluation"""
        # Truncate proposal if too long
        max_chars = 15000
        if len(proposal_text) > max_chars:
            proposal_text = proposal_text[:max_chars] + "\n\n[Proposal truncated due to length...]"

        # Format criteria list
        criteria_text = "\n".join([
            f"{i+1}. [ID: {c['id']}] {'[MANDATORY]' if c.get('is_mandatory', True) else '[OPTIONAL]'} {c['criterion_text']}"
            for i, c in enumerate(criteria)
        ])

        return f"""Evaluate this vendor proposal against the following eligibility criteria:

Vendor Proposal:
{proposal_text}

---

Eligibility Criteria to Evaluate:
{criteria_text}

---

For each criterion above, determine if the proposal demonstrates the vendor meets the requirement. Return structured JSON with your evaluation."""
