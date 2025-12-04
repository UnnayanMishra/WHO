"""
Alembic Migration Environment

Purpose:
    Configures Alembic to work with SQLAlchemy async engine and SQL Server

    This file is executed whenever alembic commands are run:
    - alembic revision --autogenerate -m "message"
    - alembic upgrade head
    - alembic downgrade -1

AI Context:
    - Uses async engine for SQL Server compatibility
    - Imports all models for autogenerate to work
    - Gets DATABASE_URL from app.core.config (not hardcoded)
    - Runs migrations synchronously (Alembic limitation)

Key Patterns:
    - Import Base metadata from models
    - Use run_async for async engine
    - Configure for SQL Server specifics
"""

import asyncio
from logging.config import fileConfig
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config
from alembic import context

# Import app config for database URL
from app.core.config import settings

# Import Base and all models for autogenerate
from app.db.base import Base
from app.models import User, TokenBlacklist  # Import all models

# This is the Alembic Config object
config = context.config

# Interpret the config file for Python logging
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Set target metadata for autogenerate
# AI Note: This must include all SQLAlchemy models
target_metadata = Base.metadata

# Set database URL from app config
# AI Note: Override alembic.ini URL with our config
# Escape % characters for ConfigParser (% is used for interpolation)
database_url = settings.DATABASE_URL.replace("+pyodbc", "+aioodbc").replace("%", "%%")
config.set_main_option("sqlalchemy.url", database_url)


def run_migrations_offline() -> None:
    """
    Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well. By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    AI Notes:
        - Used for generating SQL scripts without database connection
        - Rarely used in development
        - Useful for production deployments
    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        # SQL Server specific options
        render_as_batch=False,  # SQL Server supports ALTER TABLE
        compare_type=True,  # Detect type changes
        compare_server_default=True,  # Detect default changes
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """
    Run migrations with database connection

    Args:
        connection: SQLAlchemy connection

    AI Notes:
        - Called by run_migrations_online
        - Executes actual migration scripts
        - Uses provided connection (from async engine)
    """
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        # SQL Server specific options
        render_as_batch=False,  # SQL Server supports ALTER TABLE
        compare_type=True,  # Detect type changes
        compare_server_default=True,  # Detect default changes
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """
    Run migrations with async engine

    Creates async engine and runs migrations.

    AI Notes:
        - Required for async SQLAlchemy (our setup)
        - Uses aioodbc for SQL Server async support
        - Converts async engine to sync connection for Alembic
    """
    # Create async engine
    # AI Note: Using config from alembic.ini + our DATABASE_URL
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,  # Don't pool connections for migrations
    )

    async with connectable.connect() as connection:
        # Run migrations in sync context
        # AI Note: Alembic doesn't support async, so we run sync function
        await connection.run_sync(do_run_migrations)

    # Dispose engine
    await connectable.dispose()


def run_migrations_online() -> None:
    """
    Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    AI Notes:
        - This is the normal mode for development
        - Uses async engine (required for our setup)
        - Calls run_async_migrations via asyncio.run
    """
    asyncio.run(run_async_migrations())


# Determine which mode to run
if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
