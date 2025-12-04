"""
Database Repositories Package

Purpose:
    Data access layer for database operations

    Uses unified repository pattern with single execute function.
    All operations handled via operation parameter instead of multiple methods.

AI Context:
    This pattern was requested to simplify the repository layer.
    Instead of separate get_by_email(), update_user(), etc. methods,
    we have ONE function that handles all operations.

Usage:
    from app.db.repositories import execute_user_operation, ProjectRepository, RFPDocumentRepository

    user = await execute_user_operation(
        db=db,
        operation="get_by_email",
        email="user@who.int"
    )

    # For projects (User Story #03)
    repo = ProjectRepository()
    project = await repo.create_project(db, ...)

    # For documents (User Story #06)
    doc_repo = RFPDocumentRepository()
    document = await doc_repo.create_document(db, ...)
"""

from app.db.repositories.user import execute_user_operation
from app.db.repositories.project import ProjectRepository
from app.db.repositories.rfp_document import RFPDocumentRepository

__all__ = [
    "execute_user_operation",
    "ProjectRepository",
    "RFPDocumentRepository",
]
