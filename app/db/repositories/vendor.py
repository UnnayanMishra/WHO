"""
Vendor Repository

Purpose:
    Database operations for vendors (User Story #07)

    Handles all CRUD operations and queries for:
    - Vendor registration and management
    - Project vendor listings
    - Vendor uniqueness validation

AI Context:
    Repository pattern separates database logic from business logic.
    All queries use async SQLAlchemy.
    Vendors have unique names per project (enforced in application layer).

Usage:
    from app.db.repositories.vendor import VendorRepository

    repo = VendorRepository()
    vendor = await repo.create_vendor(db, vendor_data)
"""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import datetime
import uuid
import logging

from app.models.vendor import Vendor
from app.models.user import User
from app.models.project import Project

logger = logging.getLogger("rfp_tool.repository.vendor")


class VendorRepository:
    """
    Repository for vendor database operations

    Methods:
    - create_vendor: Create new vendor record
    - get_vendor_by_id: Get single vendor with relationships
    - get_project_vendors: Get all vendors for a project
    - check_vendor_name_exists: Check if vendor name exists in project
    - soft_delete_vendor: Mark vendor as deleted
    """

    async def create_vendor(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        vendor_name: str,
        added_by_user_id: uuid.UUID,
        contact_email: Optional[str] = None,
        contact_phone: Optional[str] = None,
        notes: Optional[str] = None
    ) -> Vendor:
        """
        Create a new vendor record

        Args:
            db: Database session
            project_id: Project ID
            vendor_name: Vendor name
            added_by_user_id: User who added the vendor
            contact_email: Optional contact email
            contact_phone: Optional contact phone
            notes: Optional notes

        Returns:
            Created vendor

        Raises:
            Exception: If database error occurs
        """
        try:
            vendor = Vendor(
                id=uuid.uuid4(),
                project_id=project_id,
                vendor_name=vendor_name,
                contact_email=contact_email,
                contact_phone=contact_phone,
                notes=notes,
                added_by_user_id=added_by_user_id,
                created_at=datetime.utcnow(),
                updated_at=datetime.utcnow()
            )

            db.add(vendor)
            await db.commit()
            await db.refresh(vendor)

            logger.info(
                "Vendor record created",
                extra={
                    "vendor_id": str(vendor.id),
                    "project_id": str(project_id),
                    "vendor_name": vendor_name
                }
            )

            return vendor

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error creating vendor record",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "vendor_name": vendor_name
                },
                exc_info=True
            )
            raise

    async def get_vendor_by_id(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID,
        include_deleted: bool = False
    ) -> Optional[Vendor]:
        """
        Get vendor by ID with all relationships loaded

        Args:
            db: Database session
            vendor_id: Vendor ID
            include_deleted: Include soft-deleted vendors

        Returns:
            Vendor or None if not found
        """
        try:
            query = select(Vendor).where(Vendor.id == vendor_id)

            if not include_deleted:
                query = query.where(Vendor.deleted_at.is_(None))

            # Load relationships
            query = query.options(
                selectinload(Vendor.project),
                selectinload(Vendor.added_by),
                selectinload(Vendor.proposals)
            )

            result = await db.execute(query)
            vendor = result.scalar_one_or_none()

            return vendor

        except Exception as e:
            logger.error(
                "Error getting vendor",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id)
                },
                exc_info=True
            )
            raise

    async def get_project_vendors(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        include_deleted: bool = False
    ) -> List[Vendor]:
        """
        Get all vendors for a project

        Args:
            db: Database session
            project_id: Project ID
            include_deleted: Include soft-deleted vendors

        Returns:
            List of vendors ordered by created_at DESC (newest first)
        """
        try:
            query = (
                select(Vendor)
                .where(Vendor.project_id == project_id)
                .options(
                    selectinload(Vendor.added_by),
                    selectinload(Vendor.proposals)
                )
                .order_by(Vendor.created_at.desc())
            )

            if not include_deleted:
                query = query.where(Vendor.deleted_at.is_(None))

            result = await db.execute(query)
            vendors = result.scalars().all()

            logger.debug(
                "Retrieved project vendors",
                extra={
                    "project_id": str(project_id),
                    "count": len(vendors)
                }
            )

            return list(vendors)

        except Exception as e:
            logger.error(
                "Error getting project vendors",
                extra={
                    "error": str(e),
                    "project_id": str(project_id)
                },
                exc_info=True
            )
            raise

    async def check_vendor_name_exists(
        self,
        db: AsyncSession,
        project_id: uuid.UUID,
        vendor_name: str,
        exclude_vendor_id: Optional[uuid.UUID] = None
    ) -> bool:
        """
        Check if vendor name already exists in project

        Args:
            db: Database session
            project_id: Project ID
            vendor_name: Vendor name to check
            exclude_vendor_id: Vendor ID to exclude from check (for updates)

        Returns:
            True if vendor name exists, False otherwise
        """
        try:
            query = select(func.count(Vendor.id)).where(
                and_(
                    Vendor.project_id == project_id,
                    Vendor.vendor_name == vendor_name,
                    Vendor.deleted_at.is_(None)
                )
            )

            # Exclude specific vendor (useful for update operations)
            if exclude_vendor_id:
                query = query.where(Vendor.id != exclude_vendor_id)

            result = await db.execute(query)
            count = result.scalar()

            return count > 0

        except Exception as e:
            logger.error(
                "Error checking vendor name existence",
                extra={
                    "error": str(e),
                    "project_id": str(project_id),
                    "vendor_name": vendor_name
                },
                exc_info=True
            )
            raise

    async def soft_delete_vendor(
        self,
        db: AsyncSession,
        vendor_id: uuid.UUID
    ) -> Optional[Vendor]:
        """
        Soft delete a vendor (mark as deleted)

        Args:
            db: Database session
            vendor_id: Vendor ID

        Returns:
            Deleted vendor or None if not found
        """
        try:
            vendor = await self.get_vendor_by_id(db, vendor_id)

            if not vendor:
                return None

            vendor.deleted_at = datetime.utcnow()
            vendor.updated_at = datetime.utcnow()

            await db.commit()
            await db.refresh(vendor)

            logger.info(
                "Vendor soft deleted",
                extra={
                    "vendor_id": str(vendor_id),
                    "vendor_name": vendor.vendor_name
                }
            )

            return vendor

        except Exception as e:
            await db.rollback()
            logger.error(
                "Error soft deleting vendor",
                extra={
                    "error": str(e),
                    "vendor_id": str(vendor_id)
                },
                exc_info=True
            )
            raise
