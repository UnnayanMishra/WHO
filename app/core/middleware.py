"""
Custom Middleware for FastAPI Application

Purpose:
    Request/response middleware for cross-cutting concerns

    Provides:
    - Request ID generation and tracking
    - Request timing and logging

AI Context:
    Middleware runs for every request/response.
    Use for global concerns that apply to all endpoints.

Usage:
    from app.core.middleware import add_request_id

    app.middleware("http")(add_request_id)
"""

import time
import uuid
import logging
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("rfp_tool.middleware")


async def add_request_id(request: Request, call_next):
    """
    Middleware to add unique request ID to all requests

    Benefits:
        - Track requests across logs
        - Correlate frontend/backend logs
        - Debug distributed systems

    Headers:
        Request: X-Request-ID (if provided by client)
        Response: X-Request-ID (generated or echoed)
    """
    # Get request ID from header or generate new one
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())

    # Store in request state for logging
    request.state.request_id = request_id

    # Process request
    response = await call_next(request)

    # Add request ID to response
    response.headers["X-Request-ID"] = request_id

    return response


async def log_requests(request: Request, call_next):
    """
    Middleware to log all requests with timing

    Logs:
        - Request method, path, query params
        - Response status code
        - Request duration
        - User ID (if authenticated)
    """
    start_time = time.time()

    # Extract request info
    method = request.method
    path = request.url.path
    query_params = dict(request.query_params)
    request_id = getattr(request.state, "request_id", "unknown")

    # Log request
    logger.info(
        f"Request started: {method} {path}",
        extra={
            "request_id": request_id,
            "method": method,
            "path": path,
            "query_params": query_params,
            "client_ip": request.client.host if request.client else None
        }
    )

    # Process request
    response = await call_next(request)

    # Calculate duration
    duration = time.time() - start_time

    # Log response
    logger.info(
        f"Request completed: {method} {path} - {response.status_code}",
        extra={
            "request_id": request_id,
            "method": method,
            "path": path,
            "status_code": response.status_code,
            "duration_ms": round(duration * 1000, 2)
        }
    )

    return response


class RequestTimingMiddleware(BaseHTTPMiddleware):
    """
    Middleware class to add X-Response-Time header

    Usage:
        app.add_middleware(RequestTimingMiddleware)
    """

    async def dispatch(self, request: Request, call_next):
        start_time = time.time()
        response = await call_next(request)
        duration = time.time() - start_time

        # Add timing header (in milliseconds)
        response.headers["X-Response-Time"] = f"{round(duration * 1000, 2)}ms"

        return response
