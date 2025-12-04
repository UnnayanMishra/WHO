"""
API Version 1 Router

Purpose:
    Main router combining all v1 endpoint routers

    Routes (Action-Based):
    - /auth: Authentication endpoints
    - /create_project, /list_projects, /get_project, /update_project, /delete_project
    - /upload_document, /list_documents, /get_document, /download_document, /delete_document
    - /users: User management endpoints (future)
    - /rfps: RFP management endpoints (future)

AI Context:
    This is the main API router for version 1.
    All endpoint routers are included here.
    Uses action-based naming convention (no nested prefixes).
    Include this router in main.py with prefix "/api/v1".

Usage:
    from app.api.v1 import api_router

    app.include_router(api_router, prefix="/api/v1")
"""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth_router,
    projects_router,
    documents_router,
    users_router,
    vendors_router,
    categories_router,
    evaluation_criteria_router,
    tags_router,
    eligibility_router
)

# Create main API router
api_router = APIRouter()

# Include endpoint routers (no prefix - routes are self-contained)
api_router.include_router(auth_router, tags=["Authentication"])
api_router.include_router(users_router, tags=["User Management"])
api_router.include_router(projects_router, tags=["projects"])
api_router.include_router(documents_router, tags=["documents"])
api_router.include_router(vendors_router, tags=["vendors"])
api_router.include_router(categories_router, tags=["categories"])
api_router.include_router(evaluation_criteria_router, tags=["evaluation_criteria"])
api_router.include_router(tags_router, tags=["tags"])
api_router.include_router(eligibility_router, tags=["eligibility"])

__all__ = ["api_router"]
