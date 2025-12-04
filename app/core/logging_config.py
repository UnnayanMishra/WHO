"""
Logging Configuration for RFP Generation Tool

Purpose:
    Configure structured JSON logging for AI-assisted debugging

    In local/dev: Verbose logs with full context
    In production: Minimal logs, errors only

AI Context:
    All logs are structured with extra context (user_id, email, request_id, etc.)
    to make debugging with AI easier. Logs include stack traces in local mode.

Usage:
    from app.core.logging_config import setup_logging, app_logger

    setup_logging()  # Call once at application startup
    app_logger.info("Message", extra={"key": "value"})
"""

import logging
import sys
from pythonjsonlogger import jsonlogger
from app.core.config import settings


def setup_logging():
    """
    Configure structured JSON logging for AI-assisted debugging

    Environment-Specific Behavior:
    - local: DEBUG level, human-readable format, SQL queries logged
    - development: INFO level, human-readable format
    - production: WARNING level, JSON format for log aggregation

    Returns:
        Logger instance
    """

    # Create root logger
    logger = logging.getLogger()

    # Set level based on environment
    if settings.ENVIRONMENT == "local":
        logger.setLevel(logging.DEBUG)
    elif settings.ENVIRONMENT == "development":
        logger.setLevel(logging.INFO)
    else:
        logger.setLevel(logging.WARNING)

    # Remove existing handlers to avoid duplicates
    logger.handlers = []

    # Create console handler
    handler = logging.StreamHandler(sys.stdout)

    # Choose formatter based on LOG_FORMAT setting
    if settings.LOG_FORMAT == "json":
        # JSON formatter for structured logs (production, log aggregation)
        formatter = jsonlogger.JsonFormatter(
            fmt='%(asctime)s %(name)s %(levelname)s %(message)s %(pathname)s %(lineno)d %(funcName)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )
    else:
        # Human-readable format for local development
        formatter = logging.Formatter(
            '%(asctime)s | %(levelname)-8s | %(name)s:%(lineno)d | %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )

    handler.setFormatter(formatter)
    logger.addHandler(handler)

    # Silence noisy libraries in production
    if settings.ENVIRONMENT != "local":
        logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
        logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
        logging.getLogger("httpx").setLevel(logging.WARNING)
    else:
        # In local mode, log SQL queries for debugging
        logging.getLogger("sqlalchemy.engine").setLevel(logging.INFO)

    logger.info(
        f"Logging configured for environment: {settings.ENVIRONMENT}",
        extra={
            "log_level": logging.getLevelName(logger.level),
            "log_format": settings.LOG_FORMAT
        }
    )

    return logger


# Create app-specific logger
app_logger = logging.getLogger("rfp_tool")
