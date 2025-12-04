"""
Enums for RFP Evaluation Tool Models

This module contains all enum definitions used across models.
"""

import enum


class CategoryStatus(str, enum.Enum):
    """
    Category status enum

    Used to activate/deactivate categories in the system.

    - ACTIVE: Category is active and appears in project creation dropdown
    - INACTIVE: Category is inactive, remains linked to existing projects but not selectable for new ones
    """
    ACTIVE = "active"
    INACTIVE = "inactive"


class ProjectStatus(str, enum.Enum):
    """
    Project lifecycle status

    Status transitions are automatic based on user actions:
    - NEW: When project is created
    - IN_PROGRESS: When first RFP document is uploaded
    - COMPLETED: When adjudication report is exported

    Transitions: NEW → IN_PROGRESS → COMPLETED (one-way only)

    Business Rules:
    - Projects can only be deleted when status = NEW
    - Projects cannot be edited when status = COMPLETED
    """
    NEW = "new"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class ProjectRole(str, enum.Enum):
    """
    User role within a specific project

    PROJECT_MANAGER: Can edit/delete project, manage members, upload documents
    PANEL_MEMBER: Can view project, evaluate proposals, but cannot edit

    Note: This is project-specific role, separate from system role (UserRole)
    An RFP Manager can add users with either role to their project.
    """
    PROJECT_MANAGER = "rfp_manager"  # Matches user story terminology
    PANEL_MEMBER = "panel_member"


class RFPType(str, enum.Enum):
    """
    Type of RFP evaluation

    TECHNICAL: Technical evaluation focus (specs, features, capabilities)
    COMMERCIAL: Commercial/pricing evaluation focus (cost, payment terms)
    MIXED: Both technical and commercial evaluation

    Note: This enum is being deprecated in favor of dynamic categories (User Story 3).
    Kept for backwards compatibility during migration.
    """
    TECHNICAL = "technical"
    COMMERCIAL = "commercial"
    MIXED = "mixed"


class UserRole(str, enum.Enum):
    """
    System-level user roles

    Note: Defined here for reference. Actual implementation may vary.
    """
    ADMIN = "ADMIN"
    RFP_MANAGER = "RFP_MANAGER"
    PANEL_MEMBER = "PANEL_MEMBER"


class CriterionStatus(str, enum.Enum):
    """
    Evaluation Criterion status enum (User Story 04)

    Used to activate/deactivate evaluation criteria in the system.

    - ACTIVE: Criterion is active and appears in project setup
    - INACTIVE: Criterion is inactive, remains in existing projects but not selectable for new ones

    Business Rules:
    - Inactive criteria don't appear in new project setup dropdowns
    - Inactive criteria remain unchanged in older projects
    - Only Super Admin can change criterion status
    """
    ACTIVE = "active"
    INACTIVE = "inactive"


class TagStatus(str, enum.Enum):
    """
    Tag status enum (User Story 05)

    Used to activate/deactivate tags for vendor document classification.

    - ACTIVE: Tag is active and appears in tagging dropdowns
    - INACTIVE: Tag is inactive, remains on previously tagged documents but not selectable for new ones

    Business Rules:
    - Inactive tags don't appear in tagging dropdowns for new documents
    - Inactive tags remain associated with previously tagged documents
    - Tags can be auto-created by Project Managers (default status: ACTIVE)
    - Only Super Admin can manage tag status
    """
    ACTIVE = "active"
    INACTIVE = "inactive"


class EligibilityStatus(str, enum.Enum):
    """
    Vendor proposal eligibility test status

    Tracks the result of automated eligibility testing for vendor proposals.

    - PENDING: Eligibility test has not been run yet
    - PASSED: Proposal passed all mandatory eligibility criteria
    - FAILED: Proposal failed one or more mandatory eligibility criteria
    - ERROR: Eligibility test encountered an error and could not complete

    Business Rules:
    - Only proposals with PASSED status can proceed to evaluation
    - PROJECT_MANAGER can re-run tests if criteria or proposals change
    - ERROR status indicates technical issues (AI failure, document parsing errors)
    """
    PENDING = "pending"
    PASSED = "passed"
    FAILED = "failed"
    ERROR = "error"
