"""
Background Workers Package

Purpose:
    Background tasks and scheduled jobs

    Workers:
    - cleanup_tokens: Remove expired tokens from blacklist

AI Context:
    Workers run in background, separate from API requests.
    Use asyncio tasks or external scheduler (APScheduler).

Usage:
    from app.workers import start_cleanup_worker

    # In main.py startup event
    asyncio.create_task(start_cleanup_worker())
"""

from app.workers.cleanup_tokens import cleanup_expired_tokens, start_cleanup_worker

__all__ = [
    "cleanup_expired_tokens",
    "start_cleanup_worker",
]
