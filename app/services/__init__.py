"""
Business Services Package

Purpose:
    Business logic layer between API endpoints and database

    Services handle:
    - Complex business workflows
    - Multi-step operations
    - Business rules and validation
    - Integration with external services

AI Context:
    Services orchestrate multiple repository calls and external integrations.
    They contain the business logic, not just data access.

Usage:
    from app.services import AuthService, ProjectService, RFPDocumentService

    auth_service = AuthService()
    result = await auth_service.authenticate_azure_ad(id_token, db)

    project_service = ProjectService()
    project = await project_service.create_project(db, data, user)

    doc_service = RFPDocumentService()
    document = await doc_service.upload_document(db, file, project_id, user)
"""

from app.services.auth import AuthService
from app.services.project import ProjectService
from app.services.rfp_document import RFPDocumentService
from app.services.azure_storage import AzureStorageService
from app.services.email import EmailService, get_email_service
from app.services.user import UserService, get_user_service

__all__ = [
    "AuthService",
    "EmailService",
    "get_email_service",
    "UserService",
    "get_user_service",
    "ProjectService",
    "RFPDocumentService",
    "AzureStorageService",
]
