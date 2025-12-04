# RFP Generation Tool

Enterprise-grade RFP (Request for Proposal) generation and management system with Azure AD Single Sign-On integration.

## Features

- ✅ **Azure AD SSO**: Microsoft identity platform integration with custom JWT tokens
- ✅ **Role-Based Access Control**: Admin and RFP Manager roles
- ✅ **Secure Authentication**: Token blacklist, automatic cleanup, session management
- ✅ **Modern Stack**: FastAPI backend + React frontend
- ✅ **Docker-First**: Containerized development and deployment
- ✅ **Production-Ready**: Azure SQL Server compatible, comprehensive logging

---

## Tech Stack

### Backend

- **Framework**: FastAPI 0.115+
- **Database**: Azure SQL Server / Azure SQL Edge (local development)
- **ORM**: SQLAlchemy 2.0 (async)
- **Migrations**: Alembic
- **Python**: 3.11+
- **Authentication**: Azure AD + JWT

### Frontend

- **Framework**: React 18+ with TypeScript
- **Build Tool**: Vite
- **UI Library**: Material-UI (MUI)
- **Routing**: React Router
- **State Management**: Zustand
- **Auth**: Microsoft MSAL (Azure AD)

### Infrastructure

- **Containers**: Docker & Docker Compose
- **Database**: Azure SQL Edge (ARM64 compatible)
- **Background Jobs**: Token cleanup worker
- **Logging**: Structured JSON logging with AI-friendly format

---

## Prerequisites

Before starting, ensure you have installed:

### Required Software

- **Docker Desktop** (4.0+)
  - Download: https://www.docker.com/products/docker-desktop
  - Verify: `docker --version` && `docker-compose --version`

- **Python** (3.11+)
  - Download: https://www.python.org/downloads/
  - Verify: `python --version`

- **Node.js** (18+) and npm
  - Download: https://nodejs.org/
  - Verify: `node --version` && `npm --version`

- **Git**
  - Verify: `git --version`

### Azure AD Application (for SSO)

- Azure AD tenant with admin access
- Application registration with client ID
- Configured redirect URIs
- API permissions granted

---

## Quick Start (TL;DR)

```bash
# 1. Clone repository
git clone <repository-url>
cd document-rfp-generation-tool

# 2. Configure environment
cp .env.example .env
# Edit .env with your Azure AD credentials

# 3. Start database
docker-compose up -d sqlserver

# 4. Initialize database (wait 30 seconds for DB to be ready)
python scripts/init_db.py --create-admin

# 5. Start backend
docker-compose up -d api

# 6. Start frontend
cd frontend
npm install
npm run dev:azuread

# 7. Access application
# Frontend: http://localhost:5173
# Backend API: http://localhost:8000
# API Docs: http://localhost:8000/api/docs
```

---

## Detailed Setup Guide

### Step 1: Clone Repository

```bash
git clone <repository-url>
cd document-rfp-generation-tool
```

### Step 2: Configure Environment Variables

#### Backend Configuration

```bash
# Copy example environment file
cp .env.example .env

# Edit with your preferred editor
nano .env  # or code .env, vim .env, etc.
```

**Required settings in `.env`:**

```bash
# Azure AD SSO Configuration
AZURE_AD_CLIENT_ID=your-azure-ad-client-id-here
AZURE_AD_TENANT_ID=your-azure-ad-tenant-id-here
AZURE_AD_AUTHORITY=https://login.microsoftonline.com/your-tenant-id
AZURE_AD_AUDIENCE=api://your-client-id

# JWT Configuration
JWT_SECRET_KEY=your-super-secret-key-min-64-chars
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
REFRESH_TOKEN_EXPIRE_DAYS=7

# Database (Docker default - no changes needed for local dev)
DATABASE_SERVER=sqlserver
DATABASE_PORT=1433
DATABASE_NAME=rfp_db
DATABASE_USER=sa
DATABASE_PASSWORD=DevPassword123!
```

**Generate secure JWT secret key:**
```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

#### Frontend Configuration

The file `frontend/.env.azuread` is pre-configured. Update if needed:

```bash
VITE_AZURE_CLIENT_ID=your-azure-ad-client-id
VITE_AZURE_AUTHORITY=https://login.microsoftonline.com/your-tenant-id
VITE_AZURE_REDIRECT_URI=http://localhost:5173/login
VITE_AZURE_SCOPES=User.Read,openid,profile,email
VITE_API_BASE_URL=http://localhost:8000/api
```

### Step 3: Start Database Container

```bash
# Start Azure SQL Edge container
docker-compose up -d sqlserver

# Check database status
docker-compose ps

# View database logs
docker logs -f rfp-sqlserver
```

**Wait for database to be ready** (look for message: "SQL Server is now ready for client connections")

This takes approximately **30 seconds** on first start.

### Step 4: Initialize Database

```bash
# Run initialization script with admin user creation
python scripts/init_db.py --create-admin

# Or specify custom admin email
python scripts/init_db.py --create-admin --admin-email admin@yourcompany.com
```

**This script will:**
- ✅ Create database (if not exists)
- ✅ Run Alembic migrations (create tables)
- ✅ Create initial admin user

**Default admin account:**
- Email: `admin@who.int`
- Must login via Azure AD SSO on first access
- Account will be linked to Azure AD on first login

### Step 5: Start Backend API

#### Option A: Using Docker (Recommended)

```bash
# Build and start API container
docker-compose up -d api

# View logs
docker logs -f rfp-api

# Check API is running
curl http://localhost:8000/health
```

Expected response:
```json
{
  "status": "healthy",
  "environment": "local",
  "version": "1.0.0"
}
```

#### Option B: Local Development (Without Docker)

```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start development server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Verify backend is running:**
- ✅ Health check: http://localhost:8000/health
- ✅ API docs: http://localhost:8000/api/docs
- ✅ Root endpoint: http://localhost:8000

### Step 6: Start Frontend Application

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies (first time only)
npm install

# Start development server with Azure AD mode
npm run dev:azuread
```

**Frontend will start on:** http://localhost:5173

**Available npm scripts:**
- `npm run dev`: Local mode (mock authentication - no backend needed)
- `npm run dev:azuread`: Azure AD SSO mode (production-like)
- `npm run build`: Production build
- `npm run preview`: Preview production build

---

## Testing the Application

### 1. Access the Application

Open your browser to: **http://localhost:5173**

### 2. Login with Azure AD

1. Click **"Sign in with Microsoft"**
2. Authenticate with your Azure AD credentials
3. On first login, Azure AD account will be linked to your user
4. You'll be redirected to the dashboard

**Note:** Users must be pre-registered in the database before they can login (see User Management section)

### 3. Test API Endpoints

#### Health Check

```bash
curl http://localhost:8000/health
```

#### Azure AD SSO Login (Programmatic)

```bash
# First, get Azure AD token from frontend or MSAL library
# Then authenticate with backend API

curl -X POST http://localhost:8000/api/v1/auth/sso/azure-ad \
  -H "Content-Type: application/json" \
  -d '{"id_token": "<your-azure-ad-id-token>"}'
```

Response:
```json
{
  "user": {
    "email": "user@example.com",
    "first_name": "First",
    "last_name": "Last",
    "id": "uuid",
    "role": "rfp_manager",
    "status": "active"
  },
  "access_token": "eyJhbGci...",
  "refresh_token": "eyJhbGci...",
  "token_type": "bearer"
}
```

#### Get Current User (Protected Endpoint)

```bash
curl -H "Authorization: Bearer <access-token>" \
  http://localhost:8000/api/v1/auth/me
```

#### Refresh Access Token

```bash
curl -X POST http://localhost:8000/api/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refresh_token": "<your-refresh-token>"}'
```

#### Logout

```bash
curl -X POST http://localhost:8000/api/v1/auth/logout \
  -H "Content-Type: application/json" \
  -d '{
    "access_token": "<your-access-token>",
    "refresh_token": "<your-refresh-token>"
  }'
```

### 4. API Documentation

Interactive API documentation available at:
- **Swagger UI**: http://localhost:8000/api/docs
- **ReDoc**: http://localhost:8000/api/redoc
- **OpenAPI JSON**: http://localhost:8000/api/openapi.json

---




### Update Configuration Files

#### Backend (.env)

```bash
AZURE_AD_CLIENT_ID=12345678-1234-1234-1234-123456789abc
AZURE_AD_TENANT_ID=87654321-4321-4321-4321-cba987654321
AZURE_AD_AUTHORITY=https://login.microsoftonline.com/87654321-4321-4321-4321-cba987654321
AZURE_AD_AUDIENCE=api://12345678-1234-1234-1234-123456789abc
```

#### Frontend (frontend/.env.azuread)

```bash
VITE_AZURE_CLIENT_ID=12345678-1234-1234-1234-123456789abc
VITE_AZURE_AUTHORITY=https://login.microsoftonline.com/87654321-4321-4321-4321-cba987654321
VITE_AZURE_REDIRECT_URI=http://localhost:5173/login
```



---

## User Management

### Pre-Register Users

Users must be pre-registered in the database before they can login via Azure AD.

#### Method 1: Using SQL (Database Access)

```sql
INSERT INTO users (id, email, first_name, last_name, role, status, created_at, updated_at)
VALUES (
  NEWID(),
  'user@example.com',
  'First',
  'Last',
  'rfp_manager',  -- or 'admin'
  'active',
  GETUTCDATE(),
  GETUTCDATE()
);
```

#### Method 2: Using API (Requires Admin Token)

```bash
curl -X POST http://localhost:8000/api/v1/users \
  -H "Authorization: Bearer <admin-access-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "first_name": "First",
    "last_name": "Last",
    "role": "rfp_manager",
    "status": "active"
  }'
```

### User Roles

- **admin**: Full system access, user management, all RFP operations
- **rfp_manager**: Can create and manage RFPs, limited access

### User Status

- **active**: Can login and access system
- **inactive**: Cannot login, account disabled
- **locked**: Temporarily locked (after failed login attempts)

---

## Development

### Backend Commands

```bash
# Activate virtual environment (if using local Python)
source venv/bin/activate

# Run tests (when test suite is implemented)
pytest
pytest --cov=app --cov-report=html

# Database migrations
alembic revision --autogenerate -m "Add new table"
alembic upgrade head
alembic downgrade -1
alembic history

# Check database connection
python scripts/init_db.py

# View API logs
docker logs -f rfp-api

# Restart API (after code changes)
docker-compose restart api

# Access database shell
docker exec -it rfp-sqlserver /opt/mssql-tools/bin/sqlcmd -S localhost -U sa -P DevPassword123!
```

### Frontend Commands

```bash
# Install new dependencies
npm install <package-name>

# Build for production
npm run build

# Preview production build
npm run preview

# Type checking
npm run type-check

# Lint code
npm run lint

# Format code
npm run format
```

### Docker Commands

```bash
# View all containers
docker-compose ps

# View logs (all services)
docker-compose logs -f

# View logs (specific service)
docker logs -f rfp-api
docker logs -f rfp-sqlserver

# Restart specific service
docker-compose restart api
docker-compose restart sqlserver

# Stop all services
docker-compose down

# Stop and remove volumes (⚠️  WARNING: Deletes all data)
docker-compose down -v

# Rebuild containers (after Dockerfile changes)
docker-compose up -d --build

# Clean up Docker system
docker system prune -a
```

---

## Troubleshooting

### Database Connection Issues

**Problem:** "Cannot connect to database" or "Login failed for user"

**Solutions:**

```bash
# 1. Check database is running
docker-compose ps

# 2. Check database logs for errors
docker logs rfp-sqlserver

# 3. Wait for database to be ready (takes ~30 seconds on first start)
docker logs -f rfp-sqlserver | grep "SQL Server is now ready"

# 4. Restart database
docker-compose restart sqlserver

# 5. Recreate database (⚠️  WARNING: Deletes all data)
docker-compose down -v
docker-compose up -d sqlserver
python scripts/init_db.py --create-admin
```

### API Not Starting

**Problem:** API container exits immediately or won't start

**Solutions:**

```bash
# 1. Check API logs for errors
docker logs rfp-api

# Common issues and fixes:
# - Database not ready → Wait 30 seconds, then restart API
# - Missing environment variables → Check .env file exists and has all required vars
# - Port 8000 already in use → Change port in docker-compose.yml
# - Python dependency errors → Rebuild container: docker-compose up -d --build api

# 2. Restart API after fixing issues
docker-compose restart api

# 3. Rebuild API container if needed
docker-compose up -d --build api
```

### Azure AD Login Issues

**Problem:** "User not registered" error after Azure AD login

**Solution:** Pre-register the user in database (see User Management section)

**Problem:** "Invalid token" or "Token validation failed"

**Solutions:**
- ✅ Verify `AZURE_AD_CLIENT_ID` matches between frontend and backend
- ✅ Verify `AZURE_AD_AUTHORITY` is correct in both configs
- ✅ Check redirect URI is exactly `http://localhost:5173/login` in Azure AD portal
- ✅ Ensure ID tokens are enabled in Azure AD app registration
- ✅ Check Azure AD app permissions are granted (User.Read, openid, profile, email)

**Problem:** "CORS error" when calling API from frontend

**Solutions:**
- Check `CORS_ORIGINS` in backend `.env` includes `http://localhost:5173`
- Restart backend after changing CORS config

### Frontend Build Issues

**Problem:** `npm install` fails

**Solutions:**

```bash
# 1. Clear npm cache
npm cache clean --force

# 2. Delete node_modules and package-lock.json
rm -rf node_modules package-lock.json

# 3. Reinstall
npm install

# 4. If still failing, check Node.js version
node --version  # Should be 18+
```

# WHO
