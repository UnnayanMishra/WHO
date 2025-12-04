#!/usr/bin/env python3
"""
RFP Evaluation Tool - Data Seeding Script

Purpose:
    Seeds the RFP Evaluation Tool database with realistic test data via API calls.

    Creates:
    - Users (RFP Managers, Panel Members)
    - Categories (Technical, Commercial, etc.)
    - Tags (Financial, Technical, etc.)
    - Evaluation Criteria with AI prompts
    - Projects (NEW, IN_PROGRESS, COMPLETED)
    - Vendors per project
    - Vendor Proposals (placeholder)

Usage:
    # Local environment
    python scripts/seed_data.py --url http://localhost:8000 --api-key YOUR_API_KEY

    # Development environment
    python scripts/seed_data.py --url https://repevaltool-d-enw-webapp01.azurewebsites.net --api-key YOUR_API_KEY

    # Custom admin
    python scripts/seed_data.py --url http://localhost:8000 --api-key YOUR_API_KEY --admin-email custom@admin.com

Requirements:
    pip install requests faker rich

AI Context:
    This script uses the test API endpoints (local/dev only) to seed data.
    All data creation follows proper dependency order and uses realistic test data.
    The script is idempotent - safe to run multiple times.
"""

import argparse
import sys
import time
from datetime import date, timedelta
from typing import Dict, List, Optional, Any
import requests
from faker import Faker
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.table import Table
from rich import print as rprint

# Initialize Faker and Rich Console
fake = Faker()
console = Console()


class ApiClient:
    """
    API Client for RFP Evaluation Tool

    Handles:
    - Authentication via test API
    - HTTP requests with retry logic
    - Token management
    - Error handling
    """

    def __init__(self, base_url: str, api_key: str, admin_email: str = "admin@who.int"):
        """
        Initialize API client

        Args:
            base_url: Base API URL (e.g., http://localhost:8000)
            api_key: TEST_API_KEY value
            admin_email: Admin user email for authentication
        """
        self.base_url = base_url.rstrip('/')
        self.api_key = api_key
        self.admin_email = admin_email
        self.access_token: Optional[str] = None
        self.session = requests.Session()

    def authenticate(self) -> bool:
        """
        Authenticate and get JWT token

        Returns:
            bool: True if successful
        """
        try:
            url = f"{self.base_url}/api/v1/auth/test/token"
            headers = {"X-API-Key": self.api_key}
            params = {"email": self.admin_email}

            response = self.session.post(url, headers=headers, params=params)
            response.raise_for_status()

            data = response.json()
            self.access_token = data["access_token"]
            return True

        except Exception as e:
            console.print(f"[red]❌ Authentication failed: {e}[/red]")
            return False

    def get_headers(self) -> Dict[str, str]:
        """Get headers with authentication token"""
        return {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json"
        }

    def post(self, endpoint: str, data: Dict, max_retries: int = 3) -> Optional[Dict]:
        """
        POST request with retry logic

        Args:
            endpoint: API endpoint (e.g., /api/v1/users)
            data: Request payload
            max_retries: Maximum retry attempts

        Returns:
            Response JSON or None on failure
        """
        url = f"{self.base_url}{endpoint}"

        for attempt in range(max_retries):
            try:
                response = self.session.post(url, json=data, headers=self.get_headers())

                # Handle duplicate resource (409)
                if response.status_code == 409:
                    return {"status": "exists", "detail": response.json().get("detail")}

                response.raise_for_status()
                return response.json()

            except requests.exceptions.RequestException as e:
                if attempt == max_retries - 1:
                    console.print(f"[yellow]⚠️  Failed after {max_retries} attempts: {e}[/yellow]")
                    return None
                time.sleep(1 * (attempt + 1))  # Exponential backoff

        return None

    def get(self, endpoint: str) -> Optional[Dict]:
        """
        GET request

        Args:
            endpoint: API endpoint

        Returns:
            Response JSON or None on failure
        """
        try:
            url = f"{self.base_url}{endpoint}"
            response = self.session.get(url, headers=self.get_headers())
            response.raise_for_status()
            return response.json()
        except Exception as e:
            console.print(f"[yellow]⚠️  GET failed: {e}[/yellow]")
            return None


class DataSeeder:
    """
    Main data seeding orchestrator

    Responsibilities:
    - Coordinate seeding in correct dependency order
    - Track created entities for foreign key references
    - Generate realistic test data
    - Report seeding progress and results
    """

    def __init__(self, client: ApiClient):
        """
        Initialize seeder

        Args:
            client: Authenticated API client
        """
        self.client = client
        self.created_users: List[Dict] = []
        self.created_categories: List[Dict] = []
        self.created_tags: List[Dict] = []
        self.created_criteria: List[Dict] = []
        self.created_projects: List[Dict] = []
        self.created_vendors: List[Dict] = []

    def seed_users(self, count: int = 10) -> int:
        """
        Create test users

        Creates:
        - 3 RFP Managers (RFP_MANAGER role)
        - 7 Panel Members (PANEL_MEMBER role)

        Args:
            count: Total users to create

        Returns:
            Number of users created
        """
        console.print("\n[cyan]👥 Creating Users...[/cyan]")

        # Create 3 RFP Managers and 7 Panel Members
        roles = ["RFP_MANAGER"] * 3 + ["PANEL_MEMBER"] * 7
        created = 0

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating {count} users...", total=count)

            for i in range(count):
                first_name = fake.first_name()
                last_name = fake.last_name()
                email = f"{first_name.lower()}.{last_name.lower()}@example.com"

                user_data = {
                    "email": email,
                    "first_name": first_name,
                    "last_name": last_name,
                    "role": roles[i],
                    "status": "active"
                }

                result = self.client.post("/api/v1/users", user_data)

                if result and result.get("status") != "exists":
                    # Activate user if status is inactive
                    if result.get("status") == "inactive":
                        activate_result = self.client.post(
                            f"/api/v1/users/{result['id']}/activate",
                            {}
                        )
                        if activate_result:
                            result = activate_result

                    self.created_users.append(result)
                    created += 1
                elif result and result.get("status") == "exists":
                    # Fetch existing user
                    pass  # We'll work with what we have

                progress.update(task, advance=1)

        console.print(f"[green]✅ Created {created} users[/green]")
        return created

    def seed_categories(self) -> int:
        """
        Create test categories

        Returns:
            Number of categories created
        """
        console.print("\n[cyan]📁 Creating Categories...[/cyan]")

        # First, fetch existing categories
        existing_response = self.client.get("/api/v1/categories")
        existing_cats = {}
        if existing_response:
            # Handle both response formats: {"categories": [...]} or {"items": [...]}
            cats_list = existing_response.get("categories") or existing_response.get("items") or []
            for cat in cats_list:
                existing_cats[cat["name"].lower()] = cat
                self.created_categories.append(cat)

        categories = [
            {"name": "Technical Evaluation", "description": "Technical capabilities and specifications"},
            {"name": "Commercial Evaluation", "description": "Pricing and commercial terms"},
            {"name": "Mixed Evaluation", "description": "Combined technical and commercial assessment"},
            {"name": "IT Infrastructure", "description": "IT infrastructure and systems"},
            {"name": "Healthcare Services", "description": "Healthcare and medical services"},
        ]

        created = 0

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating {len(categories)} categories...", total=len(categories))

            for cat in categories:
                # Skip if already exists
                if cat["name"].lower() in existing_cats:
                    progress.update(task, advance=1)
                    continue

                cat_data = {
                    "name": cat["name"],
                    "description": cat["description"]
                }

                result = self.client.post("/api/v1/categories", cat_data)

                if result and result.get("status") != "exists":
                    self.created_categories.append(result)
                    created += 1

                progress.update(task, advance=1)

        total = len(self.created_categories)
        console.print(f"[green]✅ {total} categories available ({created} created, {total-created} existing)[/green]")
        return created

    def seed_tags(self) -> int:
        """
        Create test tags

        Returns:
            Number of tags created
        """
        console.print("\n[cyan]🏷️  Creating Tags...[/cyan]")

        # Fetch existing tags
        existing_response = self.client.get("/api/v1/tags")
        existing_tags = {}
        if existing_response:
            # Handle both response formats
            tags_list = existing_response.get("tags") or existing_response.get("items") or []
            for tag in tags_list:
                existing_tags[tag["name"].lower()] = tag
                self.created_tags.append(tag)

        tag_names = [
            "Financial", "Technical", "Executive Summary", "Compliance",
            "Security", "Performance", "Scalability", "Support",
            "Training", "Implementation", "Pricing", "Timeline",
            "References", "Case Studies", "Certifications"
        ]

        created = 0

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating {len(tag_names)} tags...", total=len(tag_names))

            for name in tag_names:
                # Skip if exists
                if name.lower() in existing_tags:
                    progress.update(task, advance=1)
                    continue

                tag_data = {
                    "name": name
                }

                result = self.client.post("/api/v1/tags", tag_data)

                if result and result.get("status") != "exists":
                    self.created_tags.append(result)
                    created += 1

                progress.update(task, advance=1)

        total = len(self.created_tags)
        console.print(f"[green]✅ {total} tags available ({created} created, {total-created} existing)[/green]")
        return created

    def seed_evaluation_criteria(self) -> int:
        """
        Create evaluation criteria with AI prompts

        Returns:
            Number of criteria created
        """
        console.print("\n[cyan]📊 Creating Evaluation Criteria...[/cyan]")

        # Fetch existing criteria
        existing_response = self.client.get("/api/v1/evaluation-criteria")
        existing_criteria = {}
        if existing_response:
            # Handle both response formats
            criteria_list = existing_response.get("criteria") or existing_response.get("items") or []
            for crit in criteria_list:
                existing_criteria[crit["name"].lower()] = crit
                self.created_criteria.append(crit)

        criteria = [
            {
                "name": "Cost Analysis",
                "system_prompt": "Analyze the total cost of ownership, pricing structure, and value for money. Consider upfront costs, recurring fees, hidden costs, and long-term financial implications."
            },
            {
                "name": "Technical Capability",
                "system_prompt": "Evaluate technical specifications, features, architecture, scalability, and compatibility with existing systems. Assess technical innovation and future-proofing."
            },
            {
                "name": "Vendor Experience",
                "system_prompt": "Assess vendor's track record, similar project experience, client references, and industry reputation. Evaluate case studies and success stories."
            },
            {
                "name": "Implementation Plan",
                "system_prompt": "Review proposed implementation timeline, milestones, resource allocation, risk mitigation strategies, and project management approach."
            },
            {
                "name": "Support & Maintenance",
                "system_prompt": "Evaluate support levels, response times, maintenance schedules, update policies, and long-term support commitments."
            },
            {
                "name": "Security & Compliance",
                "system_prompt": "Assess security measures, data protection, compliance with regulations, certifications, and audit capabilities."
            },
            {
                "name": "Training & Documentation",
                "system_prompt": "Review training programs, documentation quality, knowledge transfer plans, and user enablement strategies."
            },
            {
                "name": "Innovation & Roadmap",
                "system_prompt": "Evaluate product roadmap, innovation track record, R&D investment, and alignment with future business needs."
            },
        ]

        created = 0

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating {len(criteria)} criteria...", total=len(criteria))

            for crit in criteria:
                # Skip if exists
                if crit["name"].lower() in existing_criteria:
                    progress.update(task, advance=1)
                    continue

                crit_data = {
                    "name": crit["name"],
                    "system_prompt": crit["system_prompt"]
                }

                result = self.client.post("/api/v1/evaluation-criteria", crit_data)

                if result and result.get("status") != "exists":
                    self.created_criteria.append(result)
                    created += 1

                progress.update(task, advance=1)

        total = len(self.created_criteria)
        console.print(f"[green]✅ {total} evaluation criteria available ({created} created, {total-created} existing)[/green]")
        return created

    def seed_projects(self, count: int = 6) -> int:
        """
        Create test projects

        Creates projects with different statuses:
        - 2 NEW
        - 2 IN_PROGRESS
        - 2 COMPLETED

        Args:
            count: Number of projects to create

        Returns:
            Number of projects created
        """
        console.print("\n[cyan]📋 Creating Projects...[/cyan]")

        if not self.created_categories:
            console.print("[yellow]⚠️  No categories found, skipping projects[/yellow]")
            return 0

        statuses = ["new", "new", "in_progress", "in_progress", "completed", "completed"]
        created = 0

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating {count} projects...", total=count)

            for i in range(count):
                category = self.created_categories[i % len(self.created_categories)]

                # Assign one RFP Manager (PROJECT_MANAGER role)
                # Use created users (first 3 are RFP managers for our purposes)
                rfp_manager = self.created_users[i % min(3, len(self.created_users))]

                # Create members list with one PROJECT_MANAGER
                members = [
                    {
                        "email": rfp_manager["email"],
                        "project_role": "rfp_manager"  # PROJECT_MANAGER role
                    }
                ]

                # Optionally add 1-2 panel members
                if i % 2 == 0 and len(self.created_users) > 3:
                    panel_member = self.created_users[3 + (i % (len(self.created_users) - 3))]
                    members.append({
                        "email": panel_member["email"],
                        "project_role": "panel_member"
                    })

                project_data = {
                    "name": f"{fake.catch_phrase()} - RFP {i+1}",
                    "description": fake.text(max_nb_chars=200),
                    "due_date": (date.today() + timedelta(days=30 + i*10)).isoformat(),
                    "category_id": category["id"],
                    "members": members
                }

                result = self.client.post("/api/v1/create_project", project_data)

                if result and result.get("status") != "exists":
                    self.created_projects.append(result)
                    created += 1

                progress.update(task, advance=1)

        console.print(f"[green]✅ Created {created} projects[/green]")
        return created

    def seed_vendors(self) -> int:
        """
        Create vendors for each project

        Creates 3-5 vendors per project

        Returns:
            Number of vendors created
        """
        console.print("\n[cyan]🏢 Creating Vendors...[/cyan]")

        if not self.created_projects:
            console.print("[yellow]⚠️  No projects found, skipping vendors[/yellow]")
            return 0

        created = 0
        total_vendors = len(self.created_projects) * 4  # Average 4 per project

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}")) as progress:
            task = progress.add_task(f"Creating ~{total_vendors} vendors...", total=total_vendors)

            for project in self.created_projects:
                vendor_count = fake.random_int(min=3, max=5)

                for _ in range(vendor_count):
                    vendor_data = {
                        "vendor_name": fake.company(),
                        "contact_email": fake.company_email(),
                        "contact_phone": fake.phone_number(),
                        "notes": fake.sentence()
                    }

                    result = self.client.post(
                        f"/api/v1/add_vendor/{project['id']}",
                        vendor_data
                    )

                    if result and result.get("status") != "exists":
                        self.created_vendors.append(result)
                        created += 1

                    progress.update(task, advance=1)

        console.print(f"[green]✅ Created {created} vendors[/green]")
        return created

    def print_summary(self, stats: Dict[str, int]):
        """
        Print seeding summary table

        Args:
            stats: Dictionary of entity counts
        """
        console.print("\n[bold cyan]=" * 50)
        console.print("[bold green]✅ Seeding Complete![/bold green]")
        console.print("[bold cyan]=" * 50)

        table = Table(title="Seeding Summary")
        table.add_column("Entity", style="cyan", no_wrap=True)
        table.add_column("Count", style="green", justify="right")

        for entity, count in stats.items():
            table.add_row(entity, str(count))

        console.print(table)

        # Sample IDs
        if self.created_projects:
            console.print(f"\n[dim]Sample Project IDs:[/dim]")
            for proj in self.created_projects[:3]:
                console.print(f"  • {proj['name']}: {proj['id']}")

    def run(self):
        """
        Execute complete seeding workflow

        Order:
        1. Users
        2. Categories
        3. Tags
        4. Evaluation Criteria
        5. Projects
        6. Vendors
        """
        stats = {}

        # Seed in dependency order
        stats["Users"] = self.seed_users(10)
        stats["Categories"] = self.seed_categories()
        stats["Tags"] = self.seed_tags()
        stats["Evaluation Criteria"] = self.seed_evaluation_criteria()
        stats["Projects"] = self.seed_projects(6)
        stats["Vendors"] = self.seed_vendors()
        stats["Proposals"] = 0  # Skipped (requires file uploads)

        self.print_summary(stats)


def main():
    """
    Main entry point for seeding script

    Parses arguments, authenticates, and runs seeding
    """
    parser = argparse.ArgumentParser(
        description="Seed RFP Evaluation Tool with test data",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Local environment
  python scripts/seed_data.py --url http://localhost:8000 --api-key YOUR_KEY

  # Development environment
  python scripts/seed_data.py --url https://repevaltool-d-enw-webapp01.azurewebsites.net --api-key YOUR_KEY
        """
    )

    parser.add_argument(
        "--url",
        required=True,
        help="Base API URL (e.g., http://localhost:8000)"
    )

    parser.add_argument(
        "--api-key",
        required=True,
        help="TEST_API_KEY value from .env"
    )

    parser.add_argument(
        "--admin-email",
        default="admin@who.int",
        help="Admin email for authentication (default: admin@who.int)"
    )

    args = parser.parse_args()

    # Print header
    console.print("\n[bold cyan]🌱 RFP Evaluation Tool - Data Seeder[/bold cyan]")
    console.print("[cyan]" + "=" * 50 + "[/cyan]")

    # Initialize client
    client = ApiClient(args.url, args.api_key, args.admin_email)

    # Authenticate
    console.print(f"\n[cyan]🔑 Authenticating as {args.admin_email}...[/cyan]")
    if not client.authenticate():
        console.print("[red]❌ Authentication failed. Exiting.[/red]")
        sys.exit(1)

    console.print("[green]✅ Authenticated successfully[/green]")

    # Run seeding
    seeder = DataSeeder(client)
    seeder.run()

    console.print("\n[bold green]🎉 All done! Your database is now populated with test data.[/bold green]\n")


if __name__ == "__main__":
    main()
