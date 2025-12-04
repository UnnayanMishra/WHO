"""
Token Blacklist Cleanup Worker

Purpose:
    Background job to remove expired tokens from blacklist table

    Why:
    - Tokens are blacklisted on logout with expiration time
    - After expiration, blacklist entries are no longer useful
    - Cleanup prevents database bloat
    - Runs daily to keep table size manageable

AI Context:
    This worker runs in background, independent of API requests.
    Uses asyncio tasks for non-blocking execution.

    Cleanup Logic:
    - Delete tokens where expires_at < now
    - Run every 24 hours (configurable)
    - Log number of deleted entries
    - Handle database errors gracefully

Usage:
    from app.workers import start_cleanup_worker

    # In main.py startup event
    @app.on_event("startup")
    async def startup():
        asyncio.create_task(start_cleanup_worker())
"""

import asyncio
from datetime import datetime
import logging
from sqlalchemy import delete
from sqlalchemy.exc import SQLAlchemyError

from app.db.base import AsyncSessionLocal
from app.models.token_blacklist import TokenBlacklist
from app.core.config import settings

logger = logging.getLogger("rfp_tool.workers.cleanup_tokens")


async def cleanup_expired_tokens() -> int:
    """
    Delete expired tokens from blacklist table

    Removes all blacklist entries where expires_at < current time.

    Returns:
        Number of deleted tokens

    Raises:
        SQLAlchemyError: If database operation fails

    AI Notes:
        - Uses raw delete statement for performance
        - Commits immediately after delete
        - Logs number of deleted entries
        - Returns count for monitoring

    Database Query:
        DELETE FROM token_blacklist
        WHERE expires_at < GETUTCDATE()
    """
    try:
        async with AsyncSessionLocal() as db:
            now = datetime.utcnow()

            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "Starting token cleanup",
                    extra={"current_time": now.isoformat()}
                )

            # Delete expired tokens
            # AI Note: Using SQLAlchemy delete for type safety
            stmt = delete(TokenBlacklist).where(TokenBlacklist.expires_at < now)
            result = await db.execute(stmt)
            await db.commit()

            deleted_count = result.rowcount

            logger.info(
                "Token cleanup completed",
                extra={
                    "deleted_count": deleted_count,
                    "cutoff_time": now.isoformat()
                }
            )

            return deleted_count

    except SQLAlchemyError as e:
        logger.error(
            "Token cleanup failed - Database error",
            extra={
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise

    except Exception as e:
        logger.error(
            "Token cleanup failed - Unexpected error",
            extra={
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise


async def start_cleanup_worker(interval_hours: int = 24):
    """
    Start background worker for token cleanup

    Runs cleanup_expired_tokens() at regular intervals.

    Args:
        interval_hours: Hours between cleanup runs (default: 24)

    AI Notes:
        - Runs indefinitely until application shutdown
        - Sleeps between runs (non-blocking)
        - Handles errors without crashing
        - Logs start and stop events

    Usage:
        # In main.py startup event
        @app.on_event("startup")
        async def startup():
            asyncio.create_task(start_cleanup_worker(interval_hours=24))

    Error Handling:
        - Catches cleanup errors and continues running
        - Logs errors for monitoring
        - Does not stop worker on single failure
    """
    logger.info(
        "Token cleanup worker started",
        extra={"interval_hours": interval_hours}
    )

    interval_seconds = interval_hours * 3600

    try:
        while True:
            try:
                # Run cleanup
                deleted_count = await cleanup_expired_tokens()

                if settings.ENVIRONMENT in ["local", "development"]:
                    logger.debug(
                        "Cleanup cycle completed",
                        extra={
                            "deleted_count": deleted_count,
                            "next_run_in_hours": interval_hours
                        }
                    )

            except Exception as e:
                # Log error but continue running
                logger.error(
                    "Cleanup cycle failed, will retry in next cycle",
                    extra={
                        "error": str(e),
                        "next_run_in_hours": interval_hours
                    },
                    exc_info=True
                )

            # Sleep until next cleanup
            # AI Note: Using asyncio.sleep for non-blocking wait
            await asyncio.sleep(interval_seconds)

    except asyncio.CancelledError:
        # Worker was cancelled (application shutdown)
        logger.info("Token cleanup worker stopped")
        raise

    except Exception as e:
        # Unexpected error - log and stop worker
        logger.error(
            "Token cleanup worker crashed",
            extra={
                "error": str(e),
                "error_type": type(e).__name__
            },
            exc_info=True
        )
        raise
