"""
Data Migration: Convert rfp_type to categories

Purpose:
    Migrate existing projects from rfp_type enum to category_id

Process:
    1. Create 3 default categories (Technical, Commercial, Mixed)
    2. Map existing projects' rfp_type values to categories
    3. Update all projects with category_id
    4. Verify migration completed successfully

Run after applying migration 007_add_categories_table

Usage:
    python scripts/migrate_rfp_type_to_categories.py
"""

import asyncio
import sys
from pathlib import Path

# Add project root to Python path
sys.path.append(str(Path(__file__).parent.parent))

from sqlalchemy import select, update
from app.db.base import AsyncSessionLocal
from app.models.project import Project
from app.models.category import Category
from app.models.user import User
from app.models.enums import CategoryStatus
import uuid


async def migrate_data():
    """
    Migrate rfp_type to categories

    Returns:
        bool: True if successful, False otherwise
    """
    print("=" * 70)
    print("DATA MIGRATION: rfp_type -> categories")
    print("=" * 70)
    print()

    async with AsyncSessionLocal() as db:
        try:
            # =================================================================
            # Step 1: Get first ADMIN user for created_by
            # =================================================================
            print("Step 1: Finding ADMIN user...")
            result = await db.execute(
                select(User).where(User.role == "admin").limit(1)
            )
            admin = result.scalar_one_or_none()

            if not admin:
                print("[ERR] ERROR: No admin user found. Cannot create categories.")
                print("  Please create an admin user first.")
                return False

            print(f"[OK] Using admin user: {admin.email} ({admin.id})")
            print()

            # =================================================================
            # Step 2: Create default categories
            # =================================================================
            print("Step 2: Creating default categories...")
            print("-" * 70)

            categories_map = {}
            default_categories = [
                {
                    "name": "Technical",
                    "description": "Technical RFP evaluation - focus on specs, features, and capabilities",
                    "rfp_type": "technical"
                },
                {
                    "name": "Commercial",
                    "description": "Commercial RFP evaluation - focus on cost and payment terms",
                    "rfp_type": "commercial"
                },
                {
                    "name": "Mixed",
                    "description": "Mixed technical and commercial evaluation",
                    "rfp_type": "mixed"
                }
            ]

            for cat_data in default_categories:
                # Check if category already exists
                result = await db.execute(
                    select(Category).where(Category.name == cat_data["name"])
                )
                category = result.scalar_one_or_none()

                if not category:
                    # Create new category
                    category = Category(
                        id=uuid.uuid4(),
                        name=cat_data["name"],
                        description=cat_data["description"],
                        status=CategoryStatus.ACTIVE.value,
                        created_by_user_id=admin.id
                    )
                    db.add(category)
                    await db.flush()
                    print(f"  [OK] Created: {category.name} (ID: {category.id})")
                else:
                    print(f"  [SKIP] Already exists: {category.name} (ID: {category.id})")

                categories_map[cat_data["rfp_type"]] = category.id

            await db.commit()
            print()
            print(f"[OK] Categories ready: {len(categories_map)}")
            print()

            # =================================================================
            # Step 3: Migrate existing projects
            # =================================================================
            print("Step 3: Migrating existing projects...")
            print("-" * 70)

            result = await db.execute(select(Project))
            projects = result.scalars().all()

            if not projects:
                print("  [SKIP] No projects found in database")
                print()
            else:
                updated_count = 0
                skipped_count = 0
                error_count = 0

                for project in projects:
                    if hasattr(project, 'rfp_type') and project.rfp_type:
                        rfp_type_lower = project.rfp_type.lower()

                        if rfp_type_lower in categories_map:
                            project.category_id = categories_map[rfp_type_lower]
                            updated_count += 1
                            print(f"  * {project.name}: {project.rfp_type} -> Category ID {categories_map[rfp_type_lower]}")
                        else:
                            error_count += 1
                            print(f"  [ERR] ERROR: {project.name} (unknown rfp_type: {project.rfp_type})")
                    else:
                        skipped_count += 1
                        print(f"  ! Skipped: {project.name} (no rfp_type)")

                await db.commit()
                print()
                print(f"[OK] Projects migrated: {updated_count}")
                if skipped_count > 0:
                    print(f"  ! Projects skipped: {skipped_count}")
                if error_count > 0:
                    print(f"  [ERR] Projects with errors: {error_count}")
                print()

            # =================================================================
            # Step 4: Verify migration
            # =================================================================
            print("Step 4: Verifying migration...")
            print("-" * 70)

            result = await db.execute(
                select(Project).where(Project.category_id.is_(None))
            )
            projects_without_category = result.scalars().all()

            if projects_without_category:
                print(f"[ERR] WARNING: {len(projects_without_category)} projects without category_id:")
                for p in projects_without_category:
                    rfp_type = getattr(p, 'rfp_type', 'N/A')
                    print(f"  - {p.name} (ID: {p.id}, rfp_type: {rfp_type})")
                print()
                print("[WARN] Please review and manually assign categories")
                print()
                return False

            print("[OK] All projects have category_id assigned")
            print()

            # =================================================================
            # Summary
            # =================================================================
            print("=" * 70)
            print("MIGRATION COMPLETED SUCCESSFULLY!")
            print("=" * 70)
            print(f"Categories created:  {len(categories_map)}")
            print(f"Projects migrated:   {updated_count if 'updated_count' in locals() else 0}")
            print("=" * 70)
            print()

            return True

        except Exception as e:
            await db.rollback()
            print()
            print("=" * 70)
            print("[ERR] MIGRATION FAILED")
            print("=" * 70)
            print(f"Error: {str(e)}")
            print()
            import traceback
            traceback.print_exc()
            print()
            return False


if __name__ == "__main__":
    print()
    success = asyncio.run(migrate_data())
    sys.exit(0 if success else 1)
