"""
API v1 Endpoints Package

Purpose:
    Contains all API endpoint routers

    Endpoints:
    - auth: Authentication (SSO, token refresh, logout)
    - projects: Project management (User Story #03)
    - rfp_documents: RFP document management (User Story #06)
    - users: User management (admin only)
    - rfps: RFP management
    - categories: Category management (User Story #03)
    - evaluation_criteria: Evaluation criteria management (User Story #04)

AI Context:
    Each endpoint module exports a router.
    Routers are combined in parent __init__.py.

Usage:
    from app.api.v1.endpoints import auth_router, projects_router, documents_router

    app.include_router(auth_router, prefix="/api/v1")
    app.include_router(projects_router, prefix="/api/v1")
"""

from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.users import router as users_router
from app.api.v1.endpoints.projects import router as projects_router
from app.api.v1.endpoints.rfp_documents import router as documents_router
from app.api.v1.endpoints.vendors import router as vendors_router
from app.api.v1.endpoints.categories import router as categories_router
from app.api.v1.endpoints.evaluation_criteria import router as evaluation_criteria_router
from app.api.v1.endpoints.tags import router as tags_router
from app.api.v1.endpoints.eligibility import router as eligibility_router

__all__ = [
    "auth_router",
    "users_router",
    "projects_router",
    "documents_router",
    "vendors_router",
    "categories_router",
    "evaluation_criteria_router",
    "tags_router",
    "eligibility_router",
]
