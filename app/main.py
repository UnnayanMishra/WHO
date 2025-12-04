"""
FastAPI Application Entry Point for RFP Generation Tool

Purpose:
    Main application file that initializes FastAPI, middleware, and routes

    Configures:
    - Logging (AI-friendly debugging in local/dev)
    - CORS (cross-origin requests)
    - Exception handlers (structured error responses)
    - API routes (v1 endpoints)

AI Context:
    This is the application entry point. All requests flow through middlewares
    defined here before reaching endpoints.

Usage:
    uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
import logging
import os
from pathlib import Path

from app.core.config import settings
from app.core.logging_config import setup_logging
from app.middleware.logging_middleware import LoggingMiddleware
from app.core.exceptions import register_exception_handlers

# Setup logging first (before creating app)
setup_logging()
logger = logging.getLogger("rfp_tool.main")

# Create FastAPI application
app = FastAPI(
    title="RFP Generation Tool API",
    description="AI-powered RFP generation and management system with WHO SSO integration",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json"
)

# Add logging middleware (only in local/dev for AI-assisted debugging)
if settings.ENVIRONMENT in ["local", "development"]:
    app.add_middleware(LoggingMiddleware)
    logger.info("Logging middleware enabled for AI-assisted debugging")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logger.info(
    "CORS middleware configured",
    extra={"allowed_origins": settings.CORS_ORIGINS}
)

# Register custom exception handlers
register_exception_handlers(app)


# Global exception handler with detailed logging
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """
    Catch-all exception handler for unhandled errors

    Logs full error context for AI-assisted debugging in local/dev.
    Returns generic error message in production for security.
    """
    logger.error(
        "Unhandled exception",
        extra={
            "url": str(request.url),
            "method": request.method,
            "error": str(exc),
            "error_type": type(exc).__name__,
        },
        exc_info=True  # Full stack trace in logs
    )

    # Return detailed error in dev, generic in production
    if settings.ENVIRONMENT in ["local", "development"]:
        error_detail = str(exc)
    else:
        error_detail = "An unexpected error occurred"

    return JSONResponse(
        status_code=500,
        content={
            "error": "INTERNAL_SERVER_ERROR",
            "message": error_detail
        }
    )


# Include API routers
from app.api.v1 import api_router
app.include_router(api_router, prefix="/api/v1")

logger.info("API routes registered")


@app.on_event("startup")
async def startup():
    """
    Application startup event

    Initializes:
    - Database connections
    - Azure services (Storage, Service Bus)
    - Background workers
    """
    import asyncio
    from app.workers import start_cleanup_worker
    from app.services.azure_storage import AzureStorageService

    logger.info(
        "Application starting",
        extra={
            "environment": settings.ENVIRONMENT,
            "database_server": settings.DATABASE_SERVER,
            "log_level": settings.LOG_LEVEL,
            "log_format": settings.LOG_FORMAT
        }
    )

    # Initialize Azure Storage containers (auto-create if not exist)
    if settings.ENVIRONMENT in ["development", "production"]:
        try:
            storage_service = AzureStorageService()
            await storage_service.initialize_all_containers()
            logger.info("Azure Storage containers initialized successfully")
        except Exception as e:
            # Log error but don't fail startup
            logger.error(
                f"Failed to initialize Azure Storage containers: {e}",
                extra={"error": str(e)},
                exc_info=True
            )
            logger.warning("Application will continue but storage operations may fail")

    # Start token cleanup worker (runs every 24 hours)
    asyncio.create_task(start_cleanup_worker(interval_hours=24))
    logger.info("Token cleanup worker scheduled")


@app.on_event("shutdown")
async def shutdown():
    """
    Application shutdown event

    Cleanup:
    - Close Azure AD validator HTTP client
    - Close database connections
    - Flush logs
    - Stop background workers
    """
    # Close Azure AD validator HTTP client
    from app.integrations.sso import azure_ad_validator
    await azure_ad_validator.close()

    logger.info("Application shutting down")


@app.get("/health")
async def health_check():
    """
    Health check endpoint

    Returns:
        Status and environment information
    """
    return {
        "status": "healthy",
        "environment": settings.ENVIRONMENT,
        "version": "1.0.0",
        "message": "RFP Evaluation Tool API",
    }


# Frontend Static Files Serving (similar to dashboard/app.py)
# For local testing: frontend/dist/assets (Vite output)
# For deployment: app/client/build/assets (copied from frontend/dist)
# Try both paths to support local dev and deployment
PROJECT_ROOT = Path(__file__).parent.parent
FRONTEND_DIST_PATH = PROJECT_ROOT / "frontend" / "dist"
CLIENT_BUILD_PATH = Path(__file__).parent / "client" / "build"

# Check for assets in deployment location first, then local dev location
STATIC_PATH = None
INDEX_PATH = None

# Try deployment path first (app/client/build)
if (CLIENT_BUILD_PATH / "assets").exists():
    STATIC_PATH = CLIENT_BUILD_PATH / "assets"
    INDEX_PATH = CLIENT_BUILD_PATH / "index.html"
    logger.info(f"Using deployment frontend path: {CLIENT_BUILD_PATH}")
# Fallback to local dev path (frontend/dist)
elif (FRONTEND_DIST_PATH / "assets").exists():
    STATIC_PATH = FRONTEND_DIST_PATH / "assets"
    INDEX_PATH = FRONTEND_DIST_PATH / "index.html"
    logger.info(f"Using local dev frontend path: {FRONTEND_DIST_PATH}")

# Mount assets directory (Vite outputs to 'assets')
if STATIC_PATH and STATIC_PATH.exists() and STATIC_PATH.is_dir():
    app.mount("/assets", StaticFiles(directory=str(STATIC_PATH)), name="assets")
    logger.info(f"Frontend assets mounted from {STATIC_PATH}")
else:
    logger.warning("Frontend assets not found. Run 'npm run build' in frontend directory for local testing.")

# Runtime configuration endpoint for frontend (similar to dashboard)
@app.get("/server/config.js")
async def get_runtime_config():
    """
    Runtime configuration endpoint for frontend
    Provides environment variables at runtime
    """
    config = f"""window._env_ = {{
    RTRT_APP_BASE_URL: "{os.getenv('RTRT_APP_BASE_URL', '/api/v1')}",
    RTRT_APP_ALLOWED_AAD_GROUP: "{os.getenv('RTRT_APP_ALLOWED_AAD_GROUP', 'production')}",
    RTRT_APP_REDIRECT_URI: "{os.getenv('RTRT_APP_REDIRECT_URI', '')}",
    RTRT_APP_CLIENT_ID: "{os.getenv('RTRT_APP_CLIENT_ID', settings.AZURE_AD_CLIENT_ID)}",
    RTRT_APP_AUTHORITY: "{os.getenv('RTRT_APP_AUTHORITY', settings.AZURE_AD_AUTHORITY)}",
    RTRT_TARGET_GROUP_ID: "{os.getenv('RTRT_TARGET_GROUP_ID', '')}",
}};"""
    return PlainTextResponse(config, media_type="application/javascript")

# React frontend route fallback (similar to dashboard/app.py)
# This must be last to catch all non-API routes including root "/"
@app.get("/{full_path:path}")
async def serve_react_app(full_path: str, request: Request):
    """
    Serve React app for all non-API routes
    Similar to dashboard/app.py implementation
    Handles root "/" and all frontend routes
    """
    # Don't serve frontend for API routes, health, server routes, or docs
    if (full_path.startswith("api/") or 
        full_path.startswith("health") or 
        full_path.startswith("server/") or
        full_path.startswith("docs") or
        full_path.startswith("redoc") or
        full_path.startswith("openapi.json")):
        return JSONResponse(
            status_code=404,
            content={"error": "NOT_FOUND", "message": f"Route '{full_path}' not found"}
        )
    
    # Serve index.html if it exists (for root "/" and all frontend routes)
    if INDEX_PATH and INDEX_PATH.exists():
        return FileResponse(str(INDEX_PATH))
    else:
        # Fallback to API info if frontend not built
        if full_path == "" or full_path == "/":
            return {
                "message": "RFP Generation Tool API",
                "version": "1.0.0",
                "docs": "/api/docs",
                "health": "/health",
                "note": "Frontend not built. Run 'npm run build' in frontend directory for local testing."
            }
        return JSONResponse(
            status_code=404,
            content={"error": "NOT_FOUND", "message": f"Route '{full_path}' not found"}
        )
