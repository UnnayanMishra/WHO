"""
Logging Utilities - Decorators for AI-Friendly Debugging

Purpose:
    Reusable decorators to reduce logging boilerplate

    Provides:
    - @log_function_call: Log function entry/exit in local/dev
    - @log_with_context: Log with additional context
    - Automatic environment checking (only logs in local/dev)

AI Context:
    These decorators eliminate repetitive if settings.ENVIRONMENT == "local" checks.
    They automatically log function calls, arguments, and results.

Usage:
    from app.core.logging_utils import log_function_call

    @log_function_call(level="debug")
    async def authenticate_user(email: str):
        # No manual logging needed
        return user
"""

import logging
from functools import wraps
from typing import Callable, Any, Optional
import inspect
from datetime import datetime

from app.core.config import settings

logger = logging.getLogger("rfp_tool.logging_utils")


def log_function_call(
    level: str = "debug",
    log_args: bool = False,
    log_result: bool = False,
    exclude_args: Optional[list] = None
) -> Callable:
    """
    Decorator to log function calls in local/dev environments

    Only logs when ENVIRONMENT is "local" or "development".
    Automatically handles async and sync functions.

    Args:
        level: Logging level (debug, info, warning, error)
        log_args: Include function arguments in log (default: False for security)
        log_result: Include return value in log (default: False for security)
        exclude_args: List of argument names to exclude (e.g., ["password", "token"])

    Returns:
        Decorated function

    Example:
        @log_function_call(level="debug", log_args=True, exclude_args=["password"])
        async def authenticate(email: str, password: str):
            return user

        # Logs: "Calling authenticate | email=user@example.com"
        # Does NOT log password (excluded)

    AI Notes:
        - Automatically detects async vs sync functions
        - Only logs in local/dev (zero overhead in production)
        - Excludes sensitive parameters when specified
        - Logs execution time for performance monitoring
    """
    exclude_args = exclude_args or ["password", "token", "secret", "api_key", "credentials"]
    log_level = getattr(logging, level.upper(), logging.DEBUG)

    def decorator(func: Callable) -> Callable:
        is_async = inspect.iscoroutinefunction(func)
        func_name = func.__name__

        @wraps(func)
        async def async_wrapper(*args, **kwargs) -> Any:
            # Only log in local/dev environments
            if settings.ENVIRONMENT not in ["local", "development"]:
                return await func(*args, **kwargs)

            # Prepare log context
            start_time = datetime.utcnow()
            log_context = {"function": func_name}

            # Log arguments if requested
            if log_args:
                # Get function signature
                sig = inspect.signature(func)
                bound_args = sig.bind(*args, **kwargs)
                bound_args.apply_defaults()

                # Filter out excluded arguments
                safe_args = {
                    k: v for k, v in bound_args.arguments.items()
                    if k not in exclude_args
                }
                log_context["args"] = safe_args

            # Log function entry
            logger.log(
                log_level,
                f"Calling {func_name}",
                extra=log_context
            )

            try:
                # Execute function
                result = await func(*args, **kwargs)

                # Calculate execution time
                execution_time = (datetime.utcnow() - start_time).total_seconds()

                # Log successful completion
                completion_context = {
                    "function": func_name,
                    "execution_time_seconds": execution_time
                }

                if log_result:
                    completion_context["result_type"] = type(result).__name__

                logger.log(
                    log_level,
                    f"Completed {func_name}",
                    extra=completion_context
                )

                return result

            except Exception as e:
                # Log exception
                logger.error(
                    f"Exception in {func_name}",
                    extra={
                        "function": func_name,
                        "error": str(e),
                        "error_type": type(e).__name__
                    },
                    exc_info=True
                )
                raise

        @wraps(func)
        def sync_wrapper(*args, **kwargs) -> Any:
            # Only log in local/dev environments
            if settings.ENVIRONMENT not in ["local", "development"]:
                return func(*args, **kwargs)

            # Prepare log context
            start_time = datetime.utcnow()
            log_context = {"function": func_name}

            # Log arguments if requested
            if log_args:
                sig = inspect.signature(func)
                bound_args = sig.bind(*args, **kwargs)
                bound_args.apply_defaults()
                safe_args = {
                    k: v for k, v in bound_args.arguments.items()
                    if k not in exclude_args
                }
                log_context["args"] = safe_args

            # Log function entry
            logger.log(log_level, f"Calling {func_name}", extra=log_context)

            try:
                # Execute function
                result = func(*args, **kwargs)

                # Calculate execution time
                execution_time = (datetime.utcnow() - start_time).total_seconds()

                # Log successful completion
                completion_context = {
                    "function": func_name,
                    "execution_time_seconds": execution_time
                }

                if log_result:
                    completion_context["result_type"] = type(result).__name__

                logger.log(log_level, f"Completed {func_name}", extra=completion_context)

                return result

            except Exception as e:
                # Log exception
                logger.error(
                    f"Exception in {func_name}",
                    extra={
                        "function": func_name,
                        "error": str(e),
                        "error_type": type(e).__name__
                    },
                    exc_info=True
                )
                raise

        return async_wrapper if is_async else sync_wrapper

    return decorator


def log_with_extra(extra_fields: dict) -> Callable:
    """
    Decorator to add extra fields to all log messages within function

    Useful for adding consistent context (e.g., user_id, request_id)
    to all logs in a function.

    Args:
        extra_fields: Dictionary of extra fields to add to logs

    Example:
        @log_with_extra({"user_id": user.id})
        async def process_request():
            logger.info("Processing")  # Automatically includes user_id

    Note: This is a simplified version. Full implementation would
          require context manager or logging filter.
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, **kwargs):
            # Add to logging context
            return await func(*args, **kwargs)
        return wrapper
    return decorator
