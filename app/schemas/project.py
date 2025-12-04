"""
Project Pydantic Schemas

Purpose:
    Pydantic models for project request/response validation (User Story #03)

    Separates database models (SQLAlchemy) from API models (Pydantic).

AI Context:
    All project data flowing through the API is validated by these schemas.
    Implements User Story #03 acceptance criteria.

Usage:
    from app.schemas.project import ProjectCreate, ProjectResponse

    @app.post("/projects", response_model=ProjectResponse)
    async def create_project(data: ProjectCreate):
        return project
"""

from pydantic import BaseModel, EmailStr, UUID4, Field, field_validator
from datetime import date, datetime
from typing import Optional, List
from uuid import UUID

from app.models.project import ProjectStatus, ProjectRole, RFPType
from app.schemas.category import CategoryResponse


# ============================================================================
# Project Member Schemas
# ============================================================================

class ProjectMemberCreate(BaseModel):
    """
    Schema for adding a member to a project

    Fields:
    - email: User email (must exist in users table)
    - project_role: Role in this project (rfp_manager or panel_member)
    """
    email: EmailStr = Field(
        ...,
        description="Email of user to add to project"
    )
    project_role: ProjectRole = Field(
        ...,
        description="Role in project: rfp_manager or panel_member"
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "email": "john.doe@who.int",
                "project_role": "panel_member"
            }
        }
    }


class ProjectMemberResponse(BaseModel):
    """
    Schema for project member in responses

    Fields:
    - id: Membership ID
    - user_id: User ID
    - email: User email
    - first_name: User first name
    - last_name: User last name
    - project_role: Role in this project
    - added_at: When member was added
    """
    id: UUID4 = Field(..., description="Membership identifier")
    user_id: UUID4 = Field(..., description="User identifier")
    email: EmailStr = Field(..., description="User email")
    first_name: str = Field(..., description="User first name")
    last_name: str = Field(..., description="User last name")
    project_role: ProjectRole = Field(..., description="Role in project")
    added_at: datetime = Field(..., description="When member was added")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "user_id": "123e4567-e89b-12d3-a456-426614174001",
                "email": "john.doe@who.int",
                "first_name": "John",
                "last_name": "Doe",
                "project_role": "panel_member",
                "added_at": "2025-11-09T10:30:00Z"
            }
        }
    }


# ============================================================================
# Project Schemas - Create/Update
# ============================================================================

class ProjectCreate(BaseModel):
    """
    Schema for creating a new project (User Story #06)

    Fields:
    - name: Project name (required)
    - description: Detailed description (required)
    - due_date: Project deadline (required, cannot be in past)
    - category_id: Category UUID (required, replaces rfp_type)
    - members: List of project members (required, at least one)

    Business Rules from User Story #06:
    - Name must be 3-255 characters
    - Due date cannot be in past
    - Category must exist and be ACTIVE
    - Only ADMIN can create projects
    - Must have exactly ONE PROJECT_MANAGER (no more, no less)
    - Can have multiple PANEL_MEMBERS (optional)
    - All member emails must exist in system
    - PROJECT_MANAGER users must have rfp_manager role
    """
    name: str = Field(
        ...,
        min_length=3,
        max_length=255,
        description="Project name"
    )
    description: str = Field(
        ...,
        description="Detailed project description"
    )
    due_date: date = Field(
        ...,
        description="Project deadline (cannot be in past)"
    )
    category_id: UUID = Field(
        ...,
        description="Category UUID (must be active category)"
    )
    members: List[ProjectMemberCreate] = Field(
        ...,
        min_length=1,
        description="List of project members (must include exactly ONE PROJECT_MANAGER)"
    )

    @field_validator('due_date')
    @classmethod
    def validate_due_date(cls, v: date) -> date:
        """Validate due date is not in past"""
        if v < date.today():
            raise ValueError('Due date cannot be in the past')
        return v

    @field_validator('members')
    @classmethod
    def validate_members(cls, v: List[ProjectMemberCreate]) -> List[ProjectMemberCreate]:
        """Validate exactly ONE PROJECT_MANAGER exists"""
        if not v:
            raise ValueError('At least one member is required')
        
        project_managers = [m for m in v if m.project_role == ProjectRole.PROJECT_MANAGER]
        
        if len(project_managers) == 0:
            raise ValueError('Exactly ONE PROJECT_MANAGER is required')
        elif len(project_managers) > 1:
            raise ValueError('Only ONE PROJECT_MANAGER is allowed per project')
        
        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "name": "Ghana Medical Equipment Procurement 2025",
                "description": "Purchase of ventilators and patient monitors for regional hospitals",
                "due_date": "2025-12-31",
                "category_id": "d8693886-ec11-4d9c-aec1-e9291c323bd9",
                "members": [
                    {
                        "email": "anand.khatri@e-zest.com",
                        "project_role": "rfp_manager"
                    },
                    {
                        "email": "panel.member@e-zest.com",
                        "project_role": "panel_member"
                    }
                ]
            }
        }
    }


class ProjectUpdate(BaseModel):
    """
    Schema for updating a project (User Story #06)

    All fields are optional - only provided fields will be updated.

    Business Rules from User Story #06:
    - Cannot update if status = COMPLETED
    - Due date cannot be in past
    - Category must be ACTIVE if changing
    - Can update: name, description, due_date, category_id, members
    - If updating members, must always have exactly ONE PROJECT_MANAGER
    """
    name: Optional[str] = Field(
        default=None,
        min_length=3,
        max_length=255,
        description="Project name"
    )
    description: Optional[str] = Field(
        default=None,
        description="Detailed project description"
    )
    due_date: Optional[date] = Field(
        default=None,
        description="Project deadline (cannot be in past)"
    )
    category_id: Optional[UUID] = Field(
        default=None,
        description="Category UUID (must be active category)"
    )
    members: Optional[List[ProjectMemberCreate]] = Field(
        default=None,
        description="Updated list of project members (must include exactly ONE PROJECT_MANAGER)"
    )

    @field_validator('due_date')
    @classmethod
    def validate_due_date(cls, v: Optional[date]) -> Optional[date]:
        """Validate due date is not in past"""
        if v is not None and v < date.today():
            raise ValueError('Due date cannot be in the past')
        return v

    @field_validator('members')
    @classmethod
    def validate_members(cls, v: Optional[List[ProjectMemberCreate]]) -> Optional[List[ProjectMemberCreate]]:
        """Validate exactly ONE PROJECT_MANAGER exists if members provided"""
        if v is not None:
            if not v:
                raise ValueError('If updating members, at least one member is required')
            
            project_managers = [m for m in v if m.project_role == ProjectRole.PROJECT_MANAGER]
            
            if len(project_managers) == 0:
                raise ValueError('Exactly ONE PROJECT_MANAGER is required')
            elif len(project_managers) > 1:
                raise ValueError('Only ONE PROJECT_MANAGER is allowed per project')
        
        return v

    model_config = {
        "json_schema_extra": {
            "example": {
                "name": "Ghana Medical Equipment Procurement 2025 - Updated",
                "description": "Updated description",
                "due_date": "2026-01-15",
                "category_id": "d8693886-ec11-4d9c-aec1-e9291c323bd9",
                "members": [
                    {
                        "email": "anand.khatri@e-zest.com",
                        "project_role": "rfp_manager"
                    },
                    {
                        "email": "panel.member@e-zest.com",
                        "project_role": "panel_member"
                    }
                ]
            }
        }
    }


# ============================================================================
# Project Schemas - Response
# ============================================================================

class UserBasicInfo(BaseModel):
    """Basic user information for responses"""
    id: UUID4 = Field(..., description="User identifier")
    email: EmailStr = Field(..., description="User email")
    first_name: str = Field(..., description="User first name")
    last_name: str = Field(..., description="User last name")

    model_config = {
        "from_attributes": True
    }


class ProjectResponse(BaseModel):
    """
    Schema for complete project response (User Story #03)

    Returned when getting single project details.

    Fields match User Story #03 tile display requirements:
    - Project Name
    - Short Description
    - Due Date
    - Category (replaces RFP Type)
    - User having access (members)
    - User role (project_role)
    - Status (default: New)
    - Documents count (User Story #06)
    """
    id: UUID4 = Field(..., description="Project identifier")
    name: str = Field(..., description="Project name")
    description: Optional[str] = Field(None, description="Project description")
    due_date: date = Field(..., description="Project deadline")
    category: Optional[CategoryResponse] = Field(None, description="Project category")
    status: ProjectStatus = Field(..., description="Project status")
    created_by: UserBasicInfo = Field(..., description="User who created project")
    members: List[ProjectMemberResponse] = Field(default_factory=list, description="Project members")
    documents_count: int = Field(0, description="Number of documents in project")
    created_at: datetime = Field(..., description="Creation timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")
    is_deletable: bool = Field(..., description="Can project be deleted?")
    is_editable: bool = Field(..., description="Can project be edited?")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "name": "Ghana Medical Equipment Procurement 2025",
                "description": "Purchase of ventilators and patient monitors",
                "due_date": "2025-12-31",
                "category": {
                    "id": "cat-uuid-1",
                    "name": "Technical",
                    "description": "Technical RFP evaluation",
                    "status": "active",
                    "created_by_user_id": "admin-uuid",
                    "created_at": "2025-01-01T00:00:00Z",
                    "updated_at": "2025-01-01T00:00:00Z",
                    "deleted_at": None
                },
                "status": "new",
                "created_by": {
                    "id": "123e4567-e89b-12d3-a456-426614174001",
                    "email": "manager@who.int",
                    "first_name": "John",
                    "last_name": "Manager"
                },
                "members": [
                    {
                        "id": "member-uuid-1",
                        "user_id": "user-uuid-1",
                        "email": "john.doe@who.int",
                        "first_name": "John",
                        "last_name": "Doe",
                        "project_role": "panel_member",
                        "added_at": "2025-11-09T10:30:00Z"
                    }
                ],
                "created_at": "2025-11-09T10:00:00Z",
                "updated_at": "2025-11-09T10:00:00Z",
                "is_deletable": True,
                "is_editable": True
            }
        }
    }


class ProjectListItem(BaseModel):
    """
    Schema for project in list view (User Story #03)

    Displayed as tiles on homepage.
    Shows: Project Name, Short Description, Due Date, Category, Status

    Per User Story #03: "Newly created projects tiles should appear at the top"
    """
    id: UUID4 = Field(..., description="Project identifier")
    name: str = Field(..., description="Project name")
    description: Optional[str] = Field(None, description="Short description")
    due_date: date = Field(..., description="Project deadline")
    category: Optional[CategoryResponse] = Field(None, description="Project category")
    status: ProjectStatus = Field(..., description="Project status")
    members_count: int = Field(..., description="Number of members")
    created_at: datetime = Field(..., description="Creation timestamp")

    model_config = {
        "from_attributes": True,
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "name": "Ghana Medical Equipment Procurement 2025",
                "description": "Purchase of ventilators and patient monitors for...",
                "due_date": "2025-12-31",
                "category": {
                    "id": "cat-uuid-1",
                    "name": "Technical",
                    "description": "Technical RFP evaluation",
                    "status": "active",
                    "created_by_user_id": "admin-uuid",
                    "created_at": "2025-01-01T00:00:00Z",
                    "updated_at": "2025-01-01T00:00:00Z",
                    "deleted_at": None
                },
                "status": "new",
                "members_count": 3,
                "created_at": "2025-11-09T10:00:00Z"
            }
        }
    }


class PaginatedProjectResponse(BaseModel):
    """
    Schema for paginated project list response (User Story #04)

    Wraps List[ProjectListItem] with pagination metadata.

    Fields:
    - items: List of projects for current page
    - page: Current page number (1-indexed)
    - page_size: Number of items per page
    - total: Total number of items across all pages
    - total_pages: Total number of pages
    - has_next: Whether there is a next page
    - has_prev: Whether there is a previous page
    """
    items: List[ProjectListItem] = Field(..., description="Projects for current page")
    page: int = Field(..., ge=1, description="Current page number (1-indexed)")
    page_size: int = Field(..., ge=1, le=100, description="Items per page")
    total: int = Field(..., ge=0, description="Total number of items")
    total_pages: int = Field(..., ge=0, description="Total number of pages")
    has_next: bool = Field(..., description="Whether next page exists")
    has_prev: bool = Field(..., description="Whether previous page exists")

    model_config = {
        "json_schema_extra": {
            "example": {
                "items": [
                    {
                        "id": "123e4567-e89b-12d3-a456-426614174000",
                        "name": "Ghana Medical Equipment Procurement 2025",
                        "description": "Purchase of ventilators and patient monitors",
                        "due_date": "2025-12-31",
                        "category": {
                            "id": "d8693886-ec11-4d9c-aec1-e9291c323bd9",
                            "name": "Technical",
                            "description": "Technical RFP evaluation",
                            "status": "active",
                            "created_by_user_id": "admin-uuid",
                            "created_at": "2025-01-01T00:00:00Z",
                            "updated_at": "2025-01-01T00:00:00Z",
                            "deleted_at": None
                        },
                        "status": "new",
                        "members_count": 2,
                        "created_at": "2025-11-17T10:00:00Z"
                    }
                ],
                "page": 1,
                "page_size": 20,
                "total": 9,
                "total_pages": 1,
                "has_next": False,
                "has_prev": False
            }
        }
    }
