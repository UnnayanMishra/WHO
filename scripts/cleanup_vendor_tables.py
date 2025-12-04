"""
Cleanup script to drop vendors table if it exists from failed migration
"""
import asyncio
import sys
from pathlib import Path

# Add project root to Python path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

from sqlalchemy import text
from app.db.base import engine


async def main():
    async with engine.begin() as conn:
        # Check if tables exist
        result = await conn.execute(text(
            "SELECT name FROM sys.tables WHERE name IN ('vendors', 'vendor_proposals')"
        ))
        tables = [row[0] for row in result]

        print(f"Found tables: {tables}")

        # Drop vendor_proposals first (has FK to vendors)
        if 'vendor_proposals' in tables:
            print("Dropping vendor_proposals table...")
            await conn.execute(text("DROP TABLE vendor_proposals"))
            print("Dropped vendor_proposals")

        # Drop vendors table
        if 'vendors' in tables:
            print("Dropping vendors table...")
            await conn.execute(text("DROP TABLE vendors"))
            print("Dropped vendors")

        if not tables:
            print("No vendor tables found - nothing to clean up")


if __name__ == "__main__":
    asyncio.run(main())
