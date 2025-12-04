"""
Eligibility Testing API Endpoints

Purpose:
    Action-based API endpoints for eligibility criteria extraction and proposal testing

    Implements:
    - POST /extract_criteria/{project_id} - Extract criteria from RFP (PROJECT_MANAGER only)
    - GET /list_criteria/{project_id} - List eligibility criteria (Any member)
    - POST /run_eligibility_test/{project_id}/{vendor_id} - Test single vendor (PROJECT_MANAGER only)
    - POST /run_eligibility_test_bulk/{project_id} - Test all vendors (PROJECT_MANAGER only)
    - GET /eligibility_results/{project_id} - Get all test results (Any member)
    - GET /eligibility_results/{project_id}/{vendor_id} - Get vendor results (Any member)

AI Context:
    Implements eligibility testing workflow using Azure OpenAI.
    Extracts criteria from RFP DOCX, evaluates vendor proposals, returns structured results.

Usage:
    Router registered in app/api/v1/router.py
"""

from fastapi import APIRouter, Depends, status, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
import uuid
import logging
from typing import List

from app.db.base import get_db
from app.core.dependencies import (
    get_current_project_member,
    get_current_project_manager
)
from app.core.config import settings
from app.models.user import User
from app.models.project_member import ProjectMember
from app.models.rfp_document import RFPDocument, VirusScanStatus
from app.models.vendor import Vendor
from app.models.vendor_proposal import VendorProposal
from app.models.enums import EligibilityStatus
from app.schemas.eligibility import (
    CriteriaExtractionResponse,
    CriteriaListResponse,
    EligibilityCriterionResponse,
    ProposalEligibilityTestResponse,
    BulkEligibilityTestResponse,
    ProjectEligibilityResultsResponse,
    EligibilityTestSummary,
    ProposalEligibilityResultResponse,
    ExtractCriteriaRequest,
    RunEligibilityTestRequest
)
from app.services.document_extraction import DocumentExtractionService
from app.services.eligibility_ai import EligibilityAIService
from app.services.azure_storage import AzureStorageService
from app.db.repositories.eligibility_criterion import EligibilityCriterionRepository
from app.db.repositories.proposal_eligibility import ProposalEligibilityRepository

logger = logging.getLogger("rfp_tool.api.eligibility")

router = APIRouter()


# ============================================================================
# Helper Functions
# ============================================================================

def get_storage_service():
    """Get Azure storage service"""
    return AzureStorageService()


# ============================================================================
# Criteria Extraction Endpoints
# ============================================================================

@router.post(
    "/extract_criteria/{project_id}",
    response_model=CriteriaExtractionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Extract eligibility criteria from RFP documents",
    description="Uses AI to extract eligibility criteria from project RFP DOCX documents. PROJECT_MANAGER only."
)
async def extract_criteria(
    project_id: uuid.UUID,
    request_body: ExtractCriteriaRequest = ExtractCriteriaRequest(),
    db: AsyncSession = Depends(get_db),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> CriteriaExtractionResponse:
    """
    Extract eligibility criteria from RFP documents using AI

    Business Rules:
    - Only PROJECT_MANAGERS can extract criteria
    - Reads all CLEAN RFP DOCX documents for project
    - Uses Azure OpenAI to extract structured criteria
    - Stores criteria in database
    - If force_reextract=True, deletes existing criteria first

    Args:
        project_id: Project UUID
        request_body: Optional parameters (force_reextract)
        db: Database session
        manager: Current PROJECT_MANAGER

    Returns:
        CriteriaExtractionResponse with extracted criteria

    Raises:
        400: No RFP documents or no DOCX files found
        500: AI extraction or database error
    """
    try:
        # Initialize services
        storage_service = get_storage_service()
        extraction_service = DocumentExtractionService(storage_service, db)
        ai_service = EligibilityAIService(settings)
        criterion_repo = EligibilityCriterionRepository(db)

        # Get all CLEAN RFP documents for project
        result = await db.execute(
            select(RFPDocument)
            .where(RFPDocument.project_id == project_id)
            .where(RFPDocument.virus_scan_status == VirusScanStatus.CLEAN.value)
            .where(RFPDocument.deleted_at.is_(None))
        )
        rfp_documents = list(result.scalars().all())

        if not rfp_documents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No RFP documents found for this project. Please upload RFP documents first."
            )

        # Filter for DOCX files only
        docx_documents = [
            doc for doc in rfp_documents
            if doc.original_filename.lower().endswith('.docx')
        ]

        if not docx_documents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No DOCX RFP documents found. Only DOCX format is currently supported."
            )

        # Extract text from all DOCX documents
        logger.info(f"Extracting text from {len(docx_documents)} RFP DOCX documents")
        rfp_texts = []

        for doc in docx_documents:
            text = await extraction_service.extract_text_from_rfp_document(doc)
            rfp_texts.append(text)

        # Combine all RFP text
        combined_rfp_text = "\n\n--- DOCUMENT BREAK ---\n\n".join(rfp_texts)

        # Extract criteria using AI
        logger.info(f"Extracting eligibility criteria using AI (text length: {len(combined_rfp_text)} chars)")
        extracted_criteria = await ai_service.extract_eligibility_criteria(combined_rfp_text)

        # If force_reextract, delete existing criteria
        if request_body.force_reextract:
            deleted_count = await criterion_repo.delete_all_for_project(project_id)
            logger.info(f"Deleted {deleted_count} existing criteria (force_reextract=True)")

        # Store criteria in database
        criteria_data = []
        for i, criterion in enumerate(extracted_criteria):
            criteria_data.append({
                "criterion_text": criterion.criterion_text,
                "is_mandatory": criterion.is_mandatory,
                "display_order": i + 1
            })

        stored_criteria = await criterion_repo.create_bulk(
            project_id=project_id,
            criteria_data=criteria_data,
            extracted_from_document_id=docx_documents[0].id if len(docx_documents) == 1 else None
        )

        await db.commit()

        # Build response
        response_criteria = [
            EligibilityCriterionResponse.from_orm(c)
            for c in stored_criteria
        ]

        return CriteriaExtractionResponse(
            project_id=project_id,
            criteria_count=len(response_criteria),
            criteria=response_criteria,
            message=f"Successfully extracted {len(response_criteria)} eligibility criteria from {len(docx_documents)} RFP document(s)"
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to extract criteria: {str(e)}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to extract eligibility criteria: {str(e)}"
        )


@router.get(
    "/list_criteria/{project_id}",
    response_model=CriteriaListResponse,
    summary="List eligibility criteria for project",
    description="Get all eligibility criteria extracted for a project. Any project member can view."
)
async def list_criteria(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    member: ProjectMember = Depends(get_current_project_member)
) -> CriteriaListResponse:
    """
    List all eligibility criteria for a project

    Args:
        project_id: Project UUID
        db: Database session
        member: Current project member

    Returns:
        CriteriaListResponse with list of criteria
    """
    criterion_repo = EligibilityCriterionRepository(db)
    criteria = await criterion_repo.list_active_by_project(project_id)

    response_criteria = [
        EligibilityCriterionResponse.from_orm(c)
        for c in criteria
    ]

    return CriteriaListResponse(
        project_id=project_id,
        criteria=response_criteria,
        total=len(response_criteria)
    )


# ============================================================================
# Eligibility Test Execution Endpoints
# ============================================================================

@router.post(
    "/run_eligibility_test/{project_id}/{vendor_id}",
    response_model=ProposalEligibilityTestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Run eligibility test for single vendor",
    description="Test vendor proposal against eligibility criteria using AI. PROJECT_MANAGER only."
)
async def run_eligibility_test(
    project_id: uuid.UUID,
    vendor_id: uuid.UUID,
    request_body: RunEligibilityTestRequest = RunEligibilityTestRequest(),
    db: AsyncSession = Depends(get_db),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> ProposalEligibilityTestResponse:
    """
    Run eligibility test for a single vendor's proposal

    Business Rules:
    - Only PROJECT_MANAGERS can run tests
    - Requires eligibility criteria to be extracted first
    - Requires vendor to have uploaded DOCX proposal
    - Uses AI to evaluate proposal against each criterion
    - Stores detailed per-criterion results
    - Updates VendorProposal.eligibility_status

    Args:
        project_id: Project UUID
        vendor_id: Vendor UUID
        request_body: Optional parameters (force_retest)
        db: Database session
        manager: Current PROJECT_MANAGER

    Returns:
        ProposalEligibilityTestResponse with detailed results

    Raises:
        400: No criteria, no proposal, or no DOCX files
        404: Vendor not found
        500: AI evaluation or database error
    """
    try:
        # Initialize services and repositories
        storage_service = get_storage_service()
        extraction_service = DocumentExtractionService(storage_service, db)
        ai_service = EligibilityAIService(settings)
        criterion_repo = EligibilityCriterionRepository(db)
        eligibility_repo = ProposalEligibilityRepository(db)

        # Get vendor
        vendor_result = await db.execute(
            select(Vendor)
            .where(Vendor.id == vendor_id)
            .where(Vendor.project_id == project_id)
            .where(Vendor.deleted_at.is_(None))
        )
        vendor = vendor_result.scalar_one_or_none()

        if not vendor:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Vendor {vendor_id} not found in project {project_id}"
            )

        # Get eligibility criteria
        criteria = await criterion_repo.list_active_by_project(project_id)

        if not criteria:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No eligibility criteria found. Please extract criteria from RFP documents first."
            )

        # Get vendor proposals (DOCX only, CLEAN status)
        proposals_result = await db.execute(
            select(VendorProposal)
            .where(VendorProposal.vendor_id == vendor_id)
            .where(VendorProposal.virus_scan_status == VirusScanStatus.CLEAN.value)
            .where(VendorProposal.deleted_at.is_(None))
        )
        proposals = list(proposals_result.scalars().all())

        if not proposals:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No proposal documents found for vendor {vendor.vendor_name}. Please upload proposal documents first."
            )

        # Filter for DOCX only
        docx_proposals = [
            p for p in proposals
            if p.original_filename.lower().endswith('.docx')
        ]

        if not docx_proposals:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No DOCX proposal documents found for vendor {vendor.vendor_name}. Only DOCX format is currently supported."
            )

        # Extract text from all DOCX proposals
        logger.info(f"Extracting text from {len(docx_proposals)} proposal DOCX documents for vendor {vendor.vendor_name}")
        proposal_texts = []

        for proposal in docx_proposals:
            text = await extraction_service.extract_text_from_vendor_proposal(proposal)
            proposal_texts.append(text)

        # Combine all proposal text
        combined_proposal_text = "\n\n--- DOCUMENT BREAK ---\n\n".join(proposal_texts)

        # Prepare criteria for AI evaluation
        criteria_for_ai = [
            {
                "id": str(criterion.id),
                "criterion_text": criterion.criterion_text,
                "is_mandatory": criterion.is_mandatory
            }
            for criterion in criteria
        ]

        # Create test record
        test = await eligibility_repo.create_test(
            project_id=project_id,
            vendor_proposal_id=docx_proposals[0].id,  # Primary proposal
            tested_by_user_id=manager.user_id,
            overall_status=EligibilityStatus.PENDING.value
        )

        try:
            # Evaluate proposal using AI
            logger.info(f"Evaluating proposal against {len(criteria)} criteria using AI")
            ai_results = await ai_service.evaluate_proposal_eligibility(
                combined_proposal_text,
                criteria_for_ai
            )

            # Store per-criterion results
            results_data = []
            for ai_result in ai_results:
                results_data.append({
                    "criterion_id": uuid.UUID(ai_result.criterion_id),
                    "passed": ai_result.passed,
                    "ai_reasoning": ai_result.reasoning,
                    "confidence_score": ai_result.confidence
                })

            stored_results = await eligibility_repo.add_results_bulk(
                test_id=test.id,
                results_data=results_data
            )

            # Force flush to ensure results are in database
            await db.flush()

            # Eagerly load all result attributes into memory before further operations
            results_data_loaded = []
            for result in stored_results:
                results_data_loaded.append({
                    'id': result.id,
                    'criterion_id': result.criterion_id,
                    'passed': result.passed,
                    'ai_reasoning': result.ai_reasoning,
                    'confidence_score': result.confidence_score
                })

            # Calculate overall status
            mandatory_criteria = [c for c in criteria if c.is_mandatory]
            mandatory_criterion_ids = {c.id for c in mandatory_criteria}

            failed_mandatory = any(
                not result['passed']
                for result in results_data_loaded
                if result['criterion_id'] in mandatory_criterion_ids
            )

            overall_status = (
                EligibilityStatus.FAILED.value if failed_mandatory
                else EligibilityStatus.PASSED.value
            )

            # Update test status
            test = await eligibility_repo.update_test_status(
                test_id=test.id,
                overall_status=overall_status
            )

            # Build response from loaded data (no DB access after this point)
            passed_count = sum(1 for r in results_data_loaded if r['passed'])
            failed_count = len(results_data_loaded) - passed_count

            result_responses = []
            for result_data in results_data_loaded:
                # Find matching criterion
                criterion = next(c for c in criteria if c.id == result_data['criterion_id'])

                result_responses.append(
                    ProposalEligibilityResultResponse(
                        id=result_data['id'],
                        criterion_id=result_data['criterion_id'],
                        criterion_text=criterion.criterion_text,
                        is_mandatory=criterion.is_mandatory,
                        passed=result_data['passed'],
                        ai_reasoning=result_data['ai_reasoning'],
                        confidence_score=result_data['confidence_score']
                    )
                )

            # Update vendor proposal eligibility status
            for proposal in docx_proposals:
                proposal.eligibility_status = overall_status
                proposal.last_eligibility_test_id = test.id

            await db.commit()

            return ProposalEligibilityTestResponse(
                id=test.id,
                project_id=project_id,
                vendor_proposal_id=test.vendor_proposal_id,
                vendor_id=vendor_id,
                vendor_name=vendor.vendor_name,
                overall_status=overall_status,
                error_message=None,
                tested_at=test.tested_at,
                tested_by_user_id=test.tested_by_user_id,
                tested_by_user_name=f"{manager.user.first_name} {manager.user.last_name}" if manager.user else None,
                results=result_responses,
                total_criteria=len(stored_results),
                passed_criteria=passed_count,
                failed_criteria=failed_count
            )

        except Exception as ai_error:
            # Update test status to ERROR
            await eligibility_repo.update_test_status(
                test_id=test.id,
                overall_status=EligibilityStatus.ERROR.value,
                error_message=str(ai_error)
            )
            await db.commit()
            raise

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to run eligibility test: {str(e)}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to run eligibility test: {str(e)}"
        )


@router.post(
    "/run_eligibility_test_bulk/{project_id}",
    response_model=BulkEligibilityTestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Run eligibility tests for all vendors in project",
    description="Test all vendor proposals against eligibility criteria using AI. PROJECT_MANAGER only."
)
async def run_eligibility_test_bulk(
    project_id: uuid.UUID,
    request_body: RunEligibilityTestRequest = RunEligibilityTestRequest(),
    db: AsyncSession = Depends(get_db),
    manager: ProjectMember = Depends(get_current_project_manager)
) -> BulkEligibilityTestResponse:
    """
    Run eligibility tests for all vendors in a project

    Business Rules:
    - Only PROJECT_MANAGERS can run tests
    - Tests all vendors who have uploaded DOCX proposals
    - Skips vendors without proposals
    - Continues on individual vendor failures

    Args:
        project_id: Project UUID
        request_body: Optional parameters (force_retest)
        db: Database session
        manager: Current PROJECT_MANAGER

    Returns:
        BulkEligibilityTestResponse with summary for all vendors

    Raises:
        400: No criteria extracted
        500: Database error
    """
    try:
        # Get all vendors in project
        vendors_result = await db.execute(
            select(Vendor)
            .where(Vendor.project_id == project_id)
            .where(Vendor.deleted_at.is_(None))
        )
        vendors = list(vendors_result.scalars().all())

        test_summaries = []
        successful_tests = 0
        failed_tests = 0
        vendors_passed = 0
        vendors_failed = 0

        for vendor in vendors:
            try:
                # Call single vendor test endpoint logic
                test_response = await run_eligibility_test(
                    project_id=project_id,
                    vendor_id=vendor.id,
                    request_body=request_body,
                    db=db,
                    manager=manager
                )

                successful_tests += 1

                if test_response.overall_status == EligibilityStatus.PASSED.value:
                    vendors_passed += 1
                elif test_response.overall_status == EligibilityStatus.FAILED.value:
                    vendors_failed += 1

                test_summaries.append(
                    EligibilityTestSummary(
                        vendor_id=vendor.id,
                        vendor_name=vendor.vendor_name,
                        vendor_proposal_id=test_response.vendor_proposal_id,
                        eligibility_status=test_response.overall_status,
                        last_tested_at=test_response.tested_at,
                        total_criteria=test_response.total_criteria,
                        passed_criteria=test_response.passed_criteria,
                        failed_criteria=test_response.failed_criteria,
                        has_proposal=True
                    )
                )

            except HTTPException as vendor_error:
                # Vendor has no proposal or other issue - skip
                failed_tests += 1
                test_summaries.append(
                    EligibilityTestSummary(
                        vendor_id=vendor.id,
                        vendor_name=vendor.vendor_name,
                        vendor_proposal_id=None,
                        eligibility_status=EligibilityStatus.PENDING.value,
                        last_tested_at=None,
                        total_criteria=0,
                        passed_criteria=0,
                        failed_criteria=0,
                        has_proposal=False
                    )
                )

        return BulkEligibilityTestResponse(
            project_id=project_id,
            total_vendors=len(vendors),
            successful_tests=successful_tests,
            failed_tests=failed_tests,
            vendors_passed=vendors_passed,
            vendors_failed=vendors_failed,
            test_summaries=test_summaries,
            message=f"Completed eligibility testing for {successful_tests}/{len(vendors)} vendors. "
                    f"{vendors_passed} passed, {vendors_failed} failed."
        )

    except Exception as e:
        logger.error(f"Failed to run bulk eligibility test: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to run bulk eligibility test: {str(e)}"
        )


# ============================================================================
# Eligibility Results Query Endpoints
# ============================================================================

@router.get(
    "/eligibility_results/{project_id}",
    response_model=ProjectEligibilityResultsResponse,
    summary="Get eligibility results for all vendors in project",
    description="Get summary of eligibility test results for all vendors. Any project member can view."
)
async def get_project_eligibility_results(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    member: ProjectMember = Depends(get_current_project_member)
) -> ProjectEligibilityResultsResponse:
    """
    Get eligibility results for all vendors in a project

    Args:
        project_id: Project UUID
        db: Database session
        member: Current project member

    Returns:
        ProjectEligibilityResultsResponse with all vendor summaries
    """
    eligibility_repo = ProposalEligibilityRepository(db)

    # Get all vendors
    vendors_result = await db.execute(
        select(Vendor)
        .where(Vendor.project_id == project_id)
        .where(Vendor.deleted_at.is_(None))
        .options(selectinload(Vendor.proposals))
    )
    vendors = list(vendors_result.scalars().all())

    vendor_summaries = []
    vendors_with_proposals = 0
    vendors_tested = 0
    vendors_passed = 0
    vendors_failed = 0
    vendors_pending = 0

    for vendor in vendors:
        # Get vendor proposals
        proposals = [p for p in vendor.proposals if not p.deleted_at]

        if not proposals:
            vendor_summaries.append(
                EligibilityTestSummary(
                    vendor_id=vendor.id,
                    vendor_name=vendor.vendor_name,
                    vendor_proposal_id=None,
                    eligibility_status=EligibilityStatus.PENDING.value,
                    last_tested_at=None,
                    total_criteria=0,
                    passed_criteria=0,
                    failed_criteria=0,
                    has_proposal=False
                )
            )
            vendors_pending += 1
            continue

        vendors_with_proposals += 1

        # Get latest test for any of vendor's proposals
        latest_test = None
        for proposal in proposals:
            test = await eligibility_repo.get_latest_test_for_proposal(
                proposal.id,
                include_results=True
            )
            if test and (not latest_test or test.tested_at > latest_test.tested_at):
                latest_test = test

        if latest_test:
            vendors_tested += 1

            if latest_test.overall_status == EligibilityStatus.PASSED.value:
                vendors_passed += 1
            elif latest_test.overall_status == EligibilityStatus.FAILED.value:
                vendors_failed += 1

            passed_count = sum(1 for r in latest_test.results if r.passed)

            vendor_summaries.append(
                EligibilityTestSummary(
                    vendor_id=vendor.id,
                    vendor_name=vendor.vendor_name,
                    vendor_proposal_id=latest_test.vendor_proposal_id,
                    eligibility_status=latest_test.overall_status,
                    last_tested_at=latest_test.tested_at,
                    total_criteria=len(latest_test.results),
                    passed_criteria=passed_count,
                    failed_criteria=len(latest_test.results) - passed_count,
                    has_proposal=True
                )
            )
        else:
            vendors_pending += 1
            vendor_summaries.append(
                EligibilityTestSummary(
                    vendor_id=vendor.id,
                    vendor_name=vendor.vendor_name,
                    vendor_proposal_id=proposals[0].id if proposals else None,
                    eligibility_status=EligibilityStatus.PENDING.value,
                    last_tested_at=None,
                    total_criteria=0,
                    passed_criteria=0,
                    failed_criteria=0,
                    has_proposal=True
                )
            )

    return ProjectEligibilityResultsResponse(
        project_id=project_id,
        vendors=vendor_summaries,
        total_vendors=len(vendors),
        vendors_with_proposals=vendors_with_proposals,
        vendors_tested=vendors_tested,
        vendors_passed=vendors_passed,
        vendors_failed=vendors_failed,
        vendors_pending=vendors_pending
    )


@router.get(
    "/eligibility_results/{project_id}/{vendor_id}",
    response_model=ProposalEligibilityTestResponse,
    summary="Get detailed eligibility results for specific vendor",
    description="Get detailed per-criterion results for a vendor's latest eligibility test. Any project member can view."
)
async def get_vendor_eligibility_results(
    project_id: uuid.UUID,
    vendor_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    member: ProjectMember = Depends(get_current_project_member)
) -> ProposalEligibilityTestResponse:
    """
    Get detailed eligibility test results for a specific vendor

    Args:
        project_id: Project UUID
        vendor_id: Vendor UUID
        db: Database session
        member: Current project member

    Returns:
        ProposalEligibilityTestResponse with detailed results

    Raises:
        404: Vendor not found or no test results available
    """
    eligibility_repo = ProposalEligibilityRepository(db)
    criterion_repo = EligibilityCriterionRepository(db)

    # Get vendor
    vendor_result = await db.execute(
        select(Vendor)
        .where(Vendor.id == vendor_id)
        .where(Vendor.project_id == project_id)
        .where(Vendor.deleted_at.is_(None))
        .options(selectinload(Vendor.proposals))
    )
    vendor = vendor_result.scalar_one_or_none()

    if not vendor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Vendor {vendor_id} not found in project {project_id}"
        )

    # Get latest test for any of vendor's proposals
    latest_test = None
    for proposal in vendor.proposals:
        if proposal.deleted_at:
            continue

        test = await eligibility_repo.get_latest_test_for_proposal(
            proposal.id,
            include_results=True
        )
        if test and (not latest_test or test.tested_at > latest_test.tested_at):
            latest_test = test

    if not latest_test:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No eligibility test results found for vendor {vendor.vendor_name}"
        )

    # Get criteria details
    criteria = await criterion_repo.list_active_by_project(project_id)
    criteria_map = {c.id: c for c in criteria}

    # Build response
    passed_count = sum(1 for r in latest_test.results if r.passed)

    result_responses = []
    for result in latest_test.results:
        criterion = criteria_map.get(result.criterion_id)
        if criterion:
            result_responses.append(
                ProposalEligibilityResultResponse(
                    id=result.id,
                    criterion_id=result.criterion_id,
                    criterion_text=criterion.criterion_text,
                    is_mandatory=criterion.is_mandatory,
                    passed=result.passed,
                    ai_reasoning=result.ai_reasoning,
                    confidence_score=result.confidence_score
                )
            )

    # Get tested by user info
    tested_by_name = None
    if latest_test.tested_by_user_id:
        from app.models.user import User
        user_result = await db.execute(
            select(User).where(User.id == latest_test.tested_by_user_id)
        )
        user = user_result.scalar_one_or_none()
        if user:
            tested_by_name = f"{user.first_name} {user.last_name}"

    return ProposalEligibilityTestResponse(
        id=latest_test.id,
        project_id=project_id,
        vendor_proposal_id=latest_test.vendor_proposal_id,
        vendor_id=vendor_id,
        vendor_name=vendor.vendor_name,
        overall_status=latest_test.overall_status,
        error_message=latest_test.error_message,
        tested_at=latest_test.tested_at,
        tested_by_user_id=latest_test.tested_by_user_id,
        tested_by_user_name=tested_by_name,
        results=result_responses,
        total_criteria=len(result_responses),
        passed_criteria=passed_count,
        failed_criteria=len(result_responses) - passed_count
    )
