# Data Seeding Guide

## Overview

The `seed_data.py` script populates the RFP Evaluation Tool with comprehensive test data for development and testing purposes.

## Prerequisites

### 1. Install Dependencies

```bash
pip install requests faker rich
```

Or add to `requirements.txt`:
```
requests>=2.31.0
faker>=20.0.0
rich>=13.0.0
```

### 2. Environment Requirements

- **Local** or **Development** environment (test API not available in production)
- TEST_API_KEY from `.env` file
- Admin user must exist (created by `init_db.py --create-admin`)

## Usage

### Local Environment

```bash
python scripts/seed_data.py \
  --url http://localhost:8000 \
  --api-key VhI7CmcnSWrEjxVw3BeRPyqWc27eU_ykWEizmjEf5ME
```

### Development Environment

```bash
python scripts/seed_data.py \
  --url https://repevaltool-d-enw-webapp01.azurewebsites.net \
  --api-key VhI7CmcnSWrEjxVw3BeRPyqWc27eU_ykWEizmjEf5ME
```

### Custom Admin User

```bash
python scripts/seed_data.py \
  --url http://localhost:8000 \
  --api-key YOUR_API_KEY \
  --admin-email your.admin@example.com
```

## What Gets Created

| Entity | Quantity | Description |
|--------|----------|-------------|
| **Users** | 10 | 3 RFP Managers + 7 Panel Members (all ADMIN role) |
| **Categories** | 5 | Technical, Commercial, Mixed, IT Infrastructure, Healthcare |
| **Tags** | 15 | Financial, Technical, Executive Summary, Compliance, etc. |
| **Evaluation Criteria** | 8 | Cost Analysis, Technical Capability, Experience, etc. |
| **Projects** | 6 | 2 NEW, 2 IN_PROGRESS, 2 COMPLETED |
| **Vendors** | ~24 | 3-5 vendors per project with contact info |
| **Proposals** | 0 | Skipped (requires file uploads) |

## Sample Output

```
🌱 RFP Evaluation Tool - Data Seeder
=====================================
🔑 Authenticating as admin@who.int...
✅ Authenticated successfully

👥 Creating Users...
  ✅ Created 10 users

📁 Creating Categories...
  ✅ Created 5 categories

🏷️  Creating Tags...
  ✅ Created 15 tags

📊 Creating Evaluation Criteria...
  ✅ Created 8 evaluation criteria

📋 Creating Projects...
  ✅ Created 6 projects

🏢 Creating Vendors...
  ✅ Created 24 vendors

=====================================
✅ Seeding Complete!

┏━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━┓
┃ Entity                ┃ Count ┃
┡━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━┩
│ Users                 │    10 │
│ Categories            │     5 │
│ Tags                  │    15 │
│ Evaluation Criteria   │     8 │
│ Projects              │     6 │
│ Vendors               │    24 │
│ Proposals             │     0 │
└───────────────────────┴───────┘

Sample Project IDs:
  • Synergistic clear-thinking open system - RFP 1: a1b2c3d4...
  • Robust dedicated conglomeration - RFP 2: e5f6g7h8...
  • Streamlined asymmetric infrastructure - RFP 3: i9j0k1l2...

🎉 All done! Your database is now populated with test data.
```

## Features

### ✅ Idempotent

- Safe to run multiple times
- Detects existing resources (409 conflicts)
- Only creates new entities

### 🔄 Retry Logic

- Automatic retries for network failures
- Exponential backoff (1s, 2s, 3s)
- Graceful error handling

### 🎨 Beautiful Output

- Real-time progress bars
- Color-coded status messages
- Summary table at completion
- Sample entity IDs for quick testing

### 📊 Realistic Data

- Uses Faker library for names, emails, companies
- AI-powered evaluation criteria prompts
- Proper date ranges (due dates 30-90 days out)
- Varied project statuses

## Data Details

### Users

All users created with:
- `role`: ADMIN (for testing simplicity)
- `status`: active
- Random first/last names
- Email format: `firstname.lastname@example.com`

### Categories

Predefined realistic categories:
1. Technical Evaluation
2. Commercial Evaluation
3. Mixed Evaluation
4. IT Infrastructure
5. Healthcare Services

### Evaluation Criteria

Each criterion includes:
- Descriptive name
- Detailed AI system prompt for analysis
- Active status

### Projects

Projects distributed across statuses:
- **NEW** (2 projects): Can be deleted, edited
- **IN_PROGRESS** (2 projects): Cannot be deleted, can be edited
- **COMPLETED** (2 projects): Cannot be deleted or edited

Each project has:
- Unique name (using Faker catch phrases)
- Description
- Due date (30-90 days from today)
- Assigned category
- Appropriate status

### Vendors

Each vendor includes:
- Company name (realistic via Faker)
- Contact email
- Contact phone
- Optional notes
- Associated with project

## Troubleshooting

### Authentication Failed

**Problem**: `❌ Authentication failed`

**Solutions**:
1. Verify API key is correct (check `.env` file)
2. Ensure environment is local or development (not production)
3. Confirm admin user exists (`python scripts/init_db.py --create-admin`)
4. Check URL is accessible

### Network Errors

**Problem**: Timeouts or connection refused

**Solutions**:
1. Verify backend is running (`uvicorn app.main:app --reload`)
2. Check firewall/network settings
3. Confirm URL is correct (include port for local: `:8000`)

### Duplicate Resource Errors

**Problem**: `409 Conflict - Resource already exists`

**Behavior**: Script handles gracefully, skips duplicate creation

**Note**: This is expected if running script multiple times

### No Categories Created

**Problem**: Projects not created because no categories exist

**Solution**: Ensure script completes categories step before projects

## Advanced Usage

### Environment Variables

Instead of command-line args, you can use environment variables:

```bash
export RFP_API_URL="http://localhost:8000"
export RFP_API_KEY="VhI7CmcnSWrEjxVw3BeRPyqWc27eU_ykWEizmjEf5ME"
export RFP_ADMIN_EMAIL="admin@who.int"

python scripts/seed_data.py
```

### Custom Data Quantities

Edit the script to adjust quantities:

```python
# In seed_data.py, modify the run() method:
stats["Users"] = self.seed_users(20)  # Create 20 users instead of 10
stats["Projects"] = self.seed_projects(12)  # Create 12 projects instead of 6
```

### Adding Proposal Documents

To seed proposals with actual files:

1. Create sample PDF files in `scripts/sample_proposals/`
2. Modify `seed_vendors()` to upload files:

```python
for vendor in self.created_vendors:
    files = {'file': open('scripts/sample_proposals/sample.pdf', 'rb')}
    result = self.client.post(
        f"/api/v1/projects/{vendor['project_id']}/vendors/{vendor['id']}/proposals",
        files=files
    )
```

## Related Scripts

- `scripts/init_db.py` - Initialize database schema and create admin user
- `.claude/skills/test-api/scripts/create-user.sh` - Create individual users
- `.claude/skills/test-api/scripts/list-users.sh` - List all users

## API Endpoints Used

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/auth/test/token` | POST | Get JWT token |
| `/api/v1/users` | POST | Create users |
| `/api/v1/categories` | POST | Create categories |
| `/api/v1/tags` | POST | Create tags |
| `/api/v1/evaluation-criteria` | POST | Create criteria |
| `/api/v1/projects` | POST | Create projects |
| `/api/v1/projects/{id}/vendors` | POST | Create vendors |

## Notes

- Script uses test API endpoints (unavailable in production)
- All data is for testing purposes only
- Script is idempotent - safe to run multiple times
- Vendor proposals are skipped (require file uploads)
- All timestamps are UTC
- Foreign key relationships are properly maintained
