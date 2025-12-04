"""
Database Initialization Script

Purpose:
    Initialize database for RFP Generation Tool

    Steps:
    1. Create database (if not exists)
    2. Run Alembic migrations
    3. Create initial admin user (optional)

AI Context:
    Run this script once when setting up a new environment.
    Safe to run multiple times (idempotent).

Usage:
    # From project root
    python scripts/init_db.py

    # With initial admin user
    python scripts/init_db.py --create-admin

Requirements:
    - Docker container running (docker-compose up -d)
    - .env file configured
    - Alembic migrations created
"""

import asyncio
import sys
import os
from pathlib import Path

# Add project root to Python path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

import logging
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError, OperationalError
import pyodbc

from app.core.config import settings
from app.db.base import engine, Base
from app.models import User, TokenBlacklist
from app.models.user import UserRole, UserStatus

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s | %(levelname)-8s | %(message)s'
)
logger = logging.getLogger(__name__)


async def create_database_if_not_exists():
    """
    Create database if it doesn't exist

    Connects to master database to create target database.

    AI Notes:
        - Uses pyodbc (not aioodbc) for initial connection
        - Connects to 'master' database first
        - Creates target database if missing
        - Safe to run multiple times
    """
    logger.info(f"Checking if database '{settings.DATABASE_NAME}' exists...")

    # Build connection string for master database
    # AI Note: Use master to create other databases
    import urllib.parse
    encoded_password = urllib.parse.quote_plus(settings.DATABASE_PASSWORD)
    encoded_user = urllib.parse.quote_plus(settings.DATABASE_USER)
    encoded_driver = urllib.parse.quote_plus(settings.DATABASE_DRIVER)

    conn_str = (
        f"DRIVER={{{settings.DATABASE_DRIVER}}};"
        f"SERVER={settings.DATABASE_SERVER},{settings.DATABASE_PORT};"
        f"DATABASE=master;"
        f"UID={settings.DATABASE_USER};"
        f"PWD={settings.DATABASE_PASSWORD};"
        f"TrustServerCertificate={settings.DATABASE_TRUST_CERTIFICATE};"
    )

    try:
        # Connect to master database
        # AI Note: autocommit=True required for CREATE DATABASE (can't be in transaction)
        conn = pyodbc.connect(conn_str, autocommit=False)
        cursor = conn.cursor()

        # Check if database exists
        cursor.execute(
            "SELECT database_id FROM sys.databases WHERE name = ?",
            settings.DATABASE_NAME
        )
        exists = cursor.fetchone()

        if exists:
            logger.info(f"Database '{settings.DATABASE_NAME}' already exists")
        else:
            logger.info(f"Creating database '{settings.DATABASE_NAME}'...")
            # Enable autocommit for CREATE DATABASE
            conn.autocommit = True
            # Create database
            # AI Note: Cannot use parameters for database name in CREATE DATABASE
            cursor.execute(f"CREATE DATABASE [{settings.DATABASE_NAME}]")
            logger.info(f"Database '{settings.DATABASE_NAME}' created successfully")

        cursor.close()
        conn.close()

    except Exception as e:
        logger.error(f"Error creating database: {e}")
        raise


async def run_migrations():
    """
    Run Alembic migrations

    Applies all pending migrations to bring database to latest schema.

    AI Notes:
        - Uses alembic command line via subprocess
        - Runs 'alembic upgrade head'
        - Logs migration output
    """
    logger.info("Running database migrations...")

    import subprocess

    try:
        # Run alembic upgrade head
        result = subprocess.run(
            ["alembic", "upgrade", "head"],
            cwd=str(project_root),
            capture_output=True,
            text=True,
            check=True
        )

        logger.info("Migrations completed successfully")
        if result.stdout:
            logger.debug(f"Migration output:\n{result.stdout}")

    except subprocess.CalledProcessError as e:
        logger.error(f"Migration failed: {e}")
        if e.stdout:
            logger.error(f"stdout: {e.stdout}")
        if e.stderr:
            logger.error(f"stderr: {e.stderr}")
        raise


async def create_initial_admin(email: str = "admin@who.int"):
    """
    Create initial admin user

    Creates an admin user for initial system access.

    Args:
        email: Admin email address

    AI Notes:
        - Only creates if no admin exists
        - Status set to ACTIVE
        - No password (uses Azure AD SSO)
        - Admin must link Azure AD on first login
    """
    from app.db.repositories import execute_user_operation
    from app.db.base import AsyncSessionLocal

    logger.info(f"Checking for existing admin users...")

    async with AsyncSessionLocal() as db:
        # Check if admin already exists
        existing_admin = await execute_user_operation(
            db=db,
            operation="get_by_email",
            email=email
        )

        if existing_admin:
            logger.info(f"Admin user already exists: {email}")
            return

        # Create admin user
        logger.info(f"Creating initial admin user: {email}")

        admin = await execute_user_operation(
            db=db,
            operation="create_user",
            email=email,
            first_name="System",
            last_name="Administrator",
            role=UserRole.ADMIN,
            status=UserStatus.ACTIVE,
            azure_ad_object_id=None  # Will be linked on first SSO login
        )

        logger.info(f"Admin user created successfully: {email} (ID: {admin.id})")
        logger.info("Admin must login via Azure AD SSO to link account")


async def verify_database_connection():
    """
    Verify database connection works

    Tests connection to database before running migrations.

    AI Notes:
        - Uses async engine
        - Executes simple SELECT query
        - Logs connection details
    """
    logger.info("Verifying database connection...")

    try:
        async with engine.begin() as conn:
            result = await conn.execute(text("SELECT 1"))
            result.scalar()

        logger.info("Database connection successful")
        logger.info(f"Connected to: {settings.DATABASE_SERVER}:{settings.DATABASE_PORT}/{settings.DATABASE_NAME}")

    except Exception as e:
        logger.error(f"Database connection failed: {e}")
        raise


async def main():
    """
    Main initialization workflow

    Steps:
    1. Create database (if not exists)
    2. Verify database connection
    3. Run Alembic migrations
    4. Create initial admin user (if --create-admin flag)
    """
    import argparse

    parser = argparse.ArgumentParser(description="Initialize RFP Generation Tool database")
    parser.add_argument(
        "--create-admin",
        action="store_true",
        help="Create initial admin user"
    )
    parser.add_argument(
        "--admin-email",
        type=str,
        default="admin@who.int",
        help="Admin email address (default: admin@who.int)"
    )

    args = parser.parse_args()

    try:
        logger.info("=" * 60)
        logger.info("RFP Generation Tool - Database Initialization")
        logger.info("=" * 60)
        logger.info(f"Environment: {settings.ENVIRONMENT}")
        logger.info(f"Database: {settings.DATABASE_SERVER}:{settings.DATABASE_PORT}/{settings.DATABASE_NAME}")
        logger.info("=" * 60)

        # Step 1: Create database
        await create_database_if_not_exists()

        # Step 2: Verify connection
        await verify_database_connection()

        # Step 3: Run migrations
        await run_migrations()

        # Step 4: Create admin (optional)
        if args.create_admin:
            await create_initial_admin(email=args.admin_email)

        logger.info("=" * 60)
        logger.info("Database initialization completed successfully!")
        logger.info("=" * 60)

        if args.create_admin:
            logger.info("")
            logger.info("Next steps:")
            logger.info(f"1. Admin should login via Azure AD SSO at: POST /api/v1/auth/sso/azure-ad")
            logger.info(f"2. Admin email: {args.admin_email}")
            logger.info(f"3. Azure AD account will be linked on first login")

    except Exception as e:
        logger.error("=" * 60)
        logger.error("Database initialization FAILED")
        logger.error("=" * 60)
        logger.error(f"Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
