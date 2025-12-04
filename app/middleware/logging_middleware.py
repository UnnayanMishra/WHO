"""
Logging Middleware for HTTP Request/Response Logging

Purpose:
    Log all HTTP requests and responses with full context for AI-assisted debugging

    Only active in local/development environments to avoid performance overhead
    in production and excessive log volume.

AI Context:
    Logs include request_id, method, URL, headers, body (redacted), timing, and errors.
    All logs are structured for easy parsing and debugging with AI tools.

Usage:
    from app.middleware.logging_middleware import LoggingMiddleware

    app.add_middleware(LoggingMiddleware)  # Add to FastAPI app
"""

import logging
import time
import json
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from app.core.config import settings

logger = logging.getLogger("rfp_tool.requests")


class LoggingMiddleware(BaseHTTPMiddleware):
    """
    Log all HTTP requests and responses with full context

    Only active in local/dev environments for AI-assisted debugging.
    Logs include:
    - Request: method, URL, headers, query params, body (redacted)
    - Response: status code, process time
    - Errors: full stack trace

    Security:
    - Sensitive fields (password, id_token) are redacted
    - Tokens are truncated to first 50 characters
    """

    async def dispatch(self, request: Request, call_next):
        # Only log in local/dev environments
        if settings.ENVIRONMENT not in ["local", "development"]:
            return await call_next(request)

        # Generate request ID for correlation
        request_id = request.headers.get("X-Request-ID", str(time.time()))

        # Log incoming request
        logger.info(
            "Incoming request",
            extra={
                "request_id": request_id,
                "method": request.method,
                "url": str(request.url),
                "path": request.url.path,
                "query_params": dict(request.query_params),
                "headers": dict(request.headers),
                "client_host": request.client.host if request.client else None,
            }
        )

        # Log request body for POST/PUT/PATCH
        if request.method in ["POST", "PUT", "PATCH"]:
            try:
                body = await request.body()

                # Parse JSON body
                try:
                    body_json = json.loads(body.decode())

                    # Redact sensitive fields for security
                    if "password" in body_json:
                        body_json["password"] = "***REDACTED***"
                    if "id_token" in body_json:
                        body_json["id_token"] = body_json["id_token"][:50] + "...TRUNCATED"
                    if "access_token" in body_json:
                        body_json["access_token"] = body_json["access_token"][:50] + "...TRUNCATED"
                    if "refresh_token" in body_json:
                        body_json["refresh_token"] = body_json["refresh_token"][:50] + "...TRUNCATED"

                    logger.debug(
                        "Request body",
                        extra={
                            "request_id": request_id,
                            "body": body_json
                        }
                    )
                except json.JSONDecodeError:
                    # Non-JSON body (e.g., form data)
                    logger.debug(
                        "Request body (non-JSON)",
                        extra={
                            "request_id": request_id,
                            "body": body.decode()[:500]  # First 500 chars
                        }
                    )

                # Reattach body for downstream handlers
                async def receive():
                    return {"type": "http.request", "body": body}
                request._receive = receive

            except Exception as e:
                logger.warning(
                    f"Could not read request body: {str(e)}",
                    extra={"request_id": request_id}
                )

        # Process request and measure time
        start_time = time.time()

        try:
            response = await call_next(request)
            process_time = time.time() - start_time

            # Log response
            logger.info(
                "Response sent",
                extra={
                    "request_id": request_id,
                    "status_code": response.status_code,
                    "process_time_ms": round(process_time * 1000, 2),
                    "path": request.url.path,
                }
            )

            return response

        except Exception as e:
            process_time = time.time() - start_time

            # Log error with full context
            logger.error(
                "Request failed",
                extra={
                    "request_id": request_id,
                    "error": str(e),
                    "error_type": type(e).__name__,
                    "process_time_ms": round(process_time * 1000, 2),
                    "path": request.url.path,
                },
                exc_info=True  # Include full stack trace for debugging
            )

            raise
