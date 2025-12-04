"""
Eligibility Schemas for RFP Evaluation Tool

Purpose:
    Pydantic schemas for eligibility criteria extraction and proposal testing

    Supports:
    - AI-extracted criteria from RFP documents
    - Eligibility test execution and results
    - Per-criterion pass/fail with AI reasoning

AI Context:
    These schemas handle input/output for eligibility testing workflow:
    1. Extract criteria from RFP documents
    2. Test vendor proposals against criteria
    3. Return structured results with AI explanations

Usage:
    from app.schemas.eligibility import (
        EligibilityCriterionResponse,
        CriteriaExtractionResponse,
        ProposalEligibilityTestResponse
    )
"""

from pydantic import BaseModel, Field, UUID4
from typing import List, Optional
from datetime import datetime


# ============================================================================
# Eligibility Criterion Schemas
# ============================================================================

class EligibilityCriterionBase(BaseModel):
    """Base schema for eligibility criterion"""
    criterion_text: str = Field(
        ...,
        min_length=10,
        max_length=5000,
        description="The eligibility requirement text"
    )
    is_mandatory: bool = Field(
        True,
        description="If True, failing this criterion means proposal is ineligible"
    )
    display_order: int = Field(
        0,
        ge=0,
        description="Controls presentation order in UI"
    )


class EligibilityCriterionCreate(EligibilityCriterionBase):
    """Schema for creating eligibility criterion (internal use)"""
    project_id: UUID4
    extracted_from_document_id: Optional[UUID4] = None


class EligibilityCriterionResponse(EligibilityCriterionBase):
    """Schema for eligibility criterion response"""
    id: UUID4
    project_id: UUID4
    extracted_from_document_id: Optional[UUID4] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CriteriaExtractionResponse(BaseModel):
    """Response schema for criteria extraction from RFP documents"""
    project_id: UUID4
    criteria_count: int = Field(..., description="Number of criteria extracted")
    criteria: List[EligibilityCriterionResponse]
    message: str = Field(..., description="Success message or extraction summary")


# ============================================================================
# Eligibility Test Result Schemas
# ============================================================================

class ProposalEligibilityResultResponse(BaseModel):
    """Schema for individual criterion result in eligibility test"""
    id: UUID4
    criterion_id: UUID4
    criterion_text: str = Field(..., description="The requirement being evaluated")
    is_mandatory: bool
    passed: bool = Field(..., description="Whether proposal passed this criterion")
    ai_reasoning: str = Field(..., description="AI explanation of the decision")
    confidence_score: Optional[float] = Field(
        None,
        ge=0.0,
        le=1.0,
        description="AI confidence level (0.0 to 1.0)"
    )

    class Config:
        from_attributes = True


class ProposalEligibilityTestResponse(BaseModel):
    """Schema for complete eligibility test response"""
    id: UUID4
    project_id: UUID4
    vendor_proposal_id: UUID4
    vendor_id: UUID4 = Field(..., description="Vendor being tested")
    vendor_name: str = Field(..., description="Vendor company name")
    overall_status: str = Field(
        ...,
        description="Overall eligibility status: pending/passed/failed/error"
    )
    error_message: Optional[str] = Field(
        None,
        description="Error details if status is ERROR"
    )
    tested_at: datetime
    tested_by_user_id: Optional[UUID4] = None
    tested_by_user_name: Optional[str] = None
    results: List[ProposalEligibilityResultResponse] = Field(
        [],
        description="Per-criterion test results"
    )
    total_criteria: int = Field(..., description="Total number of criteria tested")
    passed_criteria: int = Field(..., description="Number of criteria passed")
    failed_criteria: int = Field(..., description="Number of criteria failed")

    class Config:
        from_attributes = True


class EligibilityTestSummary(BaseModel):
    """Summary schema for a vendor's eligibility status"""
    vendor_id: UUID4
    vendor_name: str
    vendor_proposal_id: Optional[UUID4] = None
    eligibility_status: str = Field(
        ...,
        description="Current eligibility status: pending/passed/failed/error"
    )
    last_tested_at: Optional[datetime] = None
    total_criteria: int = 0
    passed_criteria: int = 0
    failed_criteria: int = 0
    has_proposal: bool = Field(..., description="Whether vendor has uploaded proposal")


class BulkEligibilityTestResponse(BaseModel):
    """Response schema for bulk eligibility testing"""
    project_id: UUID4
    total_vendors: int = Field(..., description="Total number of vendors tested")
    successful_tests: int = Field(..., description="Number of successful test runs")
    failed_tests: int = Field(..., description="Number of failed test runs")
    vendors_passed: int = Field(..., description="Number of vendors who passed eligibility")
    vendors_failed: int = Field(..., description="Number of vendors who failed eligibility")
    test_summaries: List[EligibilityTestSummary]
    message: str


# ============================================================================
# Request Schemas
# ============================================================================

class ExtractCriteriaRequest(BaseModel):
    """Request schema for extracting criteria (optional parameters)"""
    force_reextract: bool = Field(
        False,
        description="If True, re-extract even if criteria already exist"
    )


class RunEligibilityTestRequest(BaseModel):
    """Request schema for running eligibility test (optional parameters)"""
    force_retest: bool = Field(
        False,
        description="If True, re-run test even if already tested"
    )


# ============================================================================
# List Response Schemas
# ============================================================================

class CriteriaListResponse(BaseModel):
    """Response schema for listing eligibility criteria"""
    project_id: UUID4
    criteria: List[EligibilityCriterionResponse]
    total: int


class ProjectEligibilityResultsResponse(BaseModel):
    """Response schema for all eligibility results in a project"""
    project_id: UUID4
    vendors: List[EligibilityTestSummary]
    total_vendors: int
    vendors_with_proposals: int
    vendors_tested: int
    vendors_passed: int
    vendors_failed: int
    vendors_pending: int
