"""
Vendor Service

Purpose:
    Business logic for vendor management (User Story #07)

    Implements:
    - Vendor creation with uniqueness validation
    - Vendor listing for projects
    - Vendor details retrieval

AI Context:
    Service layer sits between API endpoints and repository layer.
    Contains all business rules from User Story #07.
    Only RFP Managers can add vendors.

Usage:
    from app.services.vendor import VendorService

    service = VendorService()
    vendor = await service.add_vendor(db, project_id, vendor_data, current_user)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
import logging
import uuid

from app.db.repositories.vendor import VendorRepository
from app.db.repositories.vendor_proposal import VendorProposalRepository
from app.db.repositories.project import ProjectRepository
from app.models.user import User
from app.schemas.vendor import (
    VendorCreate,
    VendorResponse,
    VendorListItem,
    VendorListResponse,
    UserBasicInfo
)
from app.core.exceptions import (
    NotFoundException,
    ForbiddenException,
    BadRequestException
)

logger = logging.getLogger("rfp_tool.service.vendor")


class VendorService:
    """
    Service for vendor business logic (User Story #07)

    Methods:
    - add_vendor: Add new vendor to project
    - list_vendors: Get all vendors for project
    - get_vendor: Get single vendor details
    """

    def __init__(self):
        self.vendor_repo = VendorRepository()
        self.proposal_repo = VendorProposalRepository()
        self.project_repo = ProjectRepository()

    async def add_vendor(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        vendor_data: VendorCreate,
        current_user: User
    ) -> VendorResponse:
        """
        Add new vendor to project (User Story #07)

        Business Rules:
        - Only RFP_MANAGER role can add vendors
        - Vendor name must be unique per project
        - Vendor name must be 3-255 characters
        - Project must exist and not be completed

        Args:
            db: Database session
            project_id: Project ID
            vendor_data: Vendor creation data
            current_user: User adding vendor

        Returns:
            VendorResponse with vendor details

        Raises:
            NotFoundException: If project not found
            ForbiddenException: If project is completed
            BadRequestException: If vendor name already exists
        """
        try:
            # Verify project exists
            project = await self.project_repo.get_project_by_id(db, project_id)
            if not project:
                raise NotFoundException("Project not found")

            # Check if project is editable (not completed)
            if not project.is_editable:
                raise ForbiddenException("Cannot add vendors to completed projects")

            # Check vendor name uniqueness
            name_exists = await self.vendor_repo.check_vendor_name_exists(
                db=db,
                project_id=project_id,
                vendor_name=vendor_data.vendor_name
            )

            if name_exists:
                raise BadRequestException(
                    f"Vendor '{vendor_data.vendor_name}' already exists in this project"
                )

            logger.info(
                "Adding vendor to project",
                extra={
                    "project_id": str(project_id),
                    "vendor_name": vendor_data.vendor_name,
                    "user_id": str(current_user.id)
                }
            )

            # Create vendor
            vendor = await self.vendor_repo.create_vendor(
                db=db,
                project_id=project_id,
                vendor_name=vendor_data.vendor_name,
                contact_email=vendor_data.contact_email,
                contact_phone=vendor_data.contact_phone,
                notes=vendor_data.notes,
                added_by_user_id=current_user.id
            )

            # Get proposal count (will be 0 for new vendor)
            proposal_count = await self.proposal_repo.count_vendor_proposals(
                db=db,
                vendor_id=vendor.id
            )

            # Build response
            response = VendorResponse(
                id=vendor.id,
                project_id=vendor.project_id,
                vendor_name=vendor.vendor_name,
                contact_email=vendor.contact_email,
                contact_phone=vendor.contact_phone,
                notes=vendor.notes,
                added_by=UserBasicInfo(
                    id=vendor.added_by.id,
                    email=vendor.added_by.email,
                    first_name=vendor.added_by.first_name,
                    last_name=vendor.added_by.last_name
                ),
                proposal_count=proposal_count,
                created_at=vendor.created_at,
                updated_at=vendor.updated_at
            )

            logger.info(
                "Vendor added successfully",
                extra={
                    "vendor_id": str(vendor.id),
                    "project_id": str(project_id),
                    "vendor_name": vendor.vendor_name
                }
            )

            return response

        except (NotFoundException, ForbiddenException, BadRequestException):
            # Re-raise known exceptions
            raise
        except Exception as e:
            logger.error(
                "Unexpected error adding vendor",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "vendor_name": vendor_data.vendor_name
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to add vendor: {str(e)}")

    async def list_vendors(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        current_user: User
    ) -> VendorListResponse:
        """
        List all vendors for project (User Story #07)

        Business Rules:
        - User must be member of project to view vendors
        - Vendors ordered by created_at DESC (newest first)
        - Include proposal count for each vendor

        Args:
            db: Database session
            project_id: Project ID
            current_user: Current user

        Returns:
            VendorListResponse with list of vendors

        Raises:
            NotFoundException: If project not found
        """
        try:
            # Verify project exists
            project = await self.project_repo.get_project_by_id(db, project_id)
            if not project:
                raise NotFoundException("Project not found")

            logger.debug(
                "Listing vendors for project",
                extra={
                    "project_id": str(project_id),
                    "user_id": str(current_user.id)
                }
            )

            # Get vendors from repository
            vendors = await self.vendor_repo.get_project_vendors(
                db=db,
                project_id=project_id
            )

            # Build response list
            vendor_list = []
            for vendor in vendors:
                # Get proposal count
                proposal_count = await self.proposal_repo.count_vendor_proposals(
                    db=db,
                    vendor_id=vendor.id
                )

                vendor_item = VendorListItem(
                    id=vendor.id,
                    vendor_name=vendor.vendor_name,
                    contact_email=vendor.contact_email,
                    contact_phone=vendor.contact_phone,
                    proposal_count=proposal_count,
                    added_by_name=f"{vendor.added_by.first_name} {vendor.added_by.last_name}",
                    created_at=vendor.created_at
                )
                vendor_list.append(vendor_item)

            response = VendorListResponse(
                vendors=vendor_list,
                total_count=len(vendor_list)
            )

            logger.info(
                "Retrieved vendors for project",
                extra={
                    "project_id": str(project_id),
                    "vendor_count": len(vendor_list)
                }
            )

            return response

        except NotFoundException:
            # Re-raise known exceptions
            raise
        except Exception as e:
            logger.error(
                "Unexpected error listing vendors",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to list vendors: {str(e)}")

    async def get_vendor(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        current_user: User
    ) -> VendorResponse:
        """
        Get single vendor details (User Story #07)

        Business Rules:
        - User must be member of project to view vendor

        Args:
            db: Database session
            vendor_id: Vendor ID
            current_user: Current user

        Returns:
            VendorResponse with vendor details

        Raises:
            NotFoundException: If vendor not found
        """
        try:
            # Get vendor from repository
            vendor = await self.vendor_repo.get_vendor_by_id(
                db=db,
                vendor_id=vendor_id
            )

            if not vendor:
                raise NotFoundException("Vendor not found")

            logger.debug(
                "Getting vendor details",
                extra={
                    "vendor_id": str(vendor_id),
                    "user_id": str(current_user.id)
                }
            )

            # Get proposal count
            proposal_count = await self.proposal_repo.count_vendor_proposals(
                db=db,
                vendor_id=vendor.id
            )

            # Build response
            response = VendorResponse(
                id=vendor.id,
                project_id=vendor.project_id,
                vendor_name=vendor.vendor_name,
                contact_email=vendor.contact_email,
                contact_phone=vendor.contact_phone,
                notes=vendor.notes,
                added_by=UserBasicInfo(
                    id=vendor.added_by.id,
                    email=vendor.added_by.email,
                    first_name=vendor.added_by.first_name,
                    last_name=vendor.added_by.last_name
                ),
                proposal_count=proposal_count,
                created_at=vendor.created_at,
                updated_at=vendor.updated_at
            )

            logger.info(
                "Retrieved vendor details",
                extra={
                    "vendor_id": str(vendor_id),
                    "vendor_name": vendor.vendor_name
                }
            )

            return response

        except NotFoundException:
            # Re-raise known exceptions
            raise
        except Exception as e:
            logger.error(
                "Unexpected error getting vendor",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id)
                },
                exc_info=True
            )
            raise BadRequestException(f"Failed to get vendor: {str(e)}")
