"""
Database Connection and Session Management

Purpose:
    SQLAlchemy async engine and session management for Azure SQL Server

    Provides:
    - Async engine for database operations
    - Session factory for dependency injection
    - Base class for all models

AI Context:
    All database operations use async sessions. The engine is configured
    with echo=True in local mode to log all SQL queries for debugging.

Usage:
    from app.db.base import get_db, Base

    async def endpoint(db: AsyncSession = Depends(get_db)):
        # Use db session here
        pass
"""

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
import logging

from app.core.config import settings

logger = logging.getLogger("rfp_tool.database")

# Create async engine for Azure SQL Server
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.ENVIRONMENT == "local",  # Log SQL queries in local mode for debugging
    future=True,
    pool_pre_ping=True,  # Verify connections before using them
    pool_size=10,
    max_overflow=20
)

# Log database connection info
if settings.ENVIRONMENT == "local":
    logger.info(
        "Database engine created",
        extra={
            "server": settings.DATABASE_SERVER,
            "database": settings.DATABASE_NAME,
            "driver": settings.DATABASE_DRIVER
        }
    )

# Create session factory
AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

# Base class for all models
Base = declarative_base()


async def get_db():
    """
    Dependency for FastAPI endpoints to get database session

    Usage:
        @app.get("/users")
        async def get_users(db: AsyncSession = Depends(get_db)):
            # Use db here
            pass

    Yields:
        AsyncSession: Database session

    Raises:
        Exception: If database error occurs (logged with full context)
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception as e:
            logger.error(
                "Database session error",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            await session.rollback()
            raise
        finally:
            await session.close()
