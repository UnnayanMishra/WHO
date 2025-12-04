#!/bin/bash
# Deployment Package Preparation Script
#
# Purpose:
#   Prepares the deployment package for Azure App Service
#   Copies frontend build and backend code to deployment directory
#
# Usage:
#   chmod +x scripts/prepare_deployment.sh
#   ./scripts/prepare_deployment.sh

set -e  # Exit on error

echo "======================================"
echo "RFP Evaluation Tool - Deployment Prep"
echo "======================================"

# Define paths
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEPLOYMENT_DIR="$PROJECT_ROOT/deployment"
FRONTEND_DIST="$PROJECT_ROOT/frontend/dist"
APP_DIR="$PROJECT_ROOT/app"

echo ""
echo "Step 1: Cleaning up old deployment directory..."
if [ -d "$DEPLOYMENT_DIR" ]; then
    rm -rf "$DEPLOYMENT_DIR"
    echo "✓ Removed old deployment directory"
fi

echo ""
echo "Step 2: Creating deployment directory structure..."
mkdir -p "$DEPLOYMENT_DIR/app/client/build"
echo "✓ Created deployment directory"

echo ""
echo "Step 3: Building frontend..."
cd "$PROJECT_ROOT/frontend"
if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm ci
fi
echo "Running production build with Azure AD..."
npm run build:azuread
if [ $? -ne 0 ]; then
    echo "❌ Error: Frontend build failed"
    exit 1
fi
echo "✓ Frontend built successfully (Azure AD mode)"

echo ""
echo "Step 4: Copying frontend build to deployment package..."
FRONTEND_DIST="$PROJECT_ROOT/frontend/dist"
if [ ! -d "$FRONTEND_DIST" ]; then
    echo "❌ Error: Frontend build directory not found at $FRONTEND_DIST"
    exit 1
fi

# Copy frontend dist to app/client/build (matching dashboard structure)
cp -r "$FRONTEND_DIST"/* "$DEPLOYMENT_DIR/app/client/build/"
echo "✓ Frontend build copied to app/client/build/"

echo ""
echo "Step 5: Copying backend application code..."
# Copy entire app directory
cp -r "$APP_DIR" "$DEPLOYMENT_DIR/"
echo "✓ Backend code copied"

echo ""
echo "Step 6: Copying deployment configuration files..."
# Copy requirements.txt
cp "$PROJECT_ROOT/requirements.txt" "$DEPLOYMENT_DIR/"

# Copy alembic directory (database migrations)
cp -r "$PROJECT_ROOT/alembic" "$DEPLOYMENT_DIR/"
cp "$PROJECT_ROOT/alembic.ini" "$DEPLOYMENT_DIR/"

# Copy scripts directory
mkdir -p "$DEPLOYMENT_DIR/scripts"
cp "$PROJECT_ROOT/scripts/init_db.py" "$DEPLOYMENT_DIR/scripts/" 2>/dev/null || true

# Copy .env.production as .env
if [ -f "$PROJECT_ROOT/.env.production" ]; then
    cp "$PROJECT_ROOT/.env.production" "$DEPLOYMENT_DIR/.env"
    echo "✓ Production environment config copied"
else
    echo "⚠️  Warning: .env.production not found"
fi

echo "✓ Configuration files copied"

echo ""
echo "Step 7: Creating startup script..."
cat > "$DEPLOYMENT_DIR/startup.sh" << 'EOF'
#!/bin/bash
# Azure App Service Startup Script
# Simplified to match dashboard project for faster startup

# Function to log with timestamp
log() {
    echo "[$(date +'%Y-%m-%dT%H:%M:%S%z')] $1"
}

log "Starting RFP Evaluation Tool..."
cd /home/site/wwwroot

# Install ODBC Driver 18 for SQL Server (required for database connectivity)
# Azure App Service Linux may have restrictions, so we try to install if needed
if command -v odbcinst >/dev/null 2>&1 && odbcinst -q -d 2>/dev/null | grep -q "ODBC Driver 18 for SQL Server"; then
    log "ODBC Driver 18 for SQL Server already installed"
else
    log "Attempting to install ODBC Driver 18 for SQL Server..."
    # Try to install (may require root or may fail - that's OK, will be handled by Azure)
    if command -v apt-get >/dev/null 2>&1; then
        curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg 2>/dev/null || true
        curl -fsSL https://packages.microsoft.com/config/debian/11/prod.list > /tmp/mssql-release.list 2>/dev/null || true
        if [ -f /tmp/mssql-release.list ]; then
            cat /tmp/mssql-release.list | tee /etc/apt/sources.list.d/mssql-release.list >/dev/null 2>&1 || true
        fi
        apt-get update -qq 2>/dev/null || log "apt-get update failed (may need root)"
        ACCEPT_EULA=Y DEBIAN_FRONTEND=noninteractive apt-get install -y msodbcsql18 unixodbc-dev 2>/dev/null || log "ODBC Driver installation failed (may need root or custom image)"
    else
        log "apt-get not available, skipping ODBC driver installation"
        log "NOTE: ODBC Driver 18 must be pre-installed in the App Service image"
    fi
fi

# Install Python dependencies
# We keep this because we are using Zip deploy, not containers yet.
# Set SKIP_PIP_INSTALL=true in Azure if you want to skip this.
if [ "$SKIP_PIP_INSTALL" = "true" ]; then
    log "Skipping pip install (SKIP_PIP_INSTALL=true)"
else
    log "Installing Python dependencies..."
    pip install --upgrade pip --disable-pip-version-check
    pip install -r requirements.txt --disable-pip-version-check
    log "Dependencies installed"
fi

# Database Migrations and Initialization
# Migrations run automatically on startup unless SKIP_MIGRATIONS=true
# Admin creation runs automatically unless SKIP_ADMIN_CREATION=true

if [ "$SKIP_MIGRATIONS" != "true" ]; then
    log "Running database migrations..."
    if python -m alembic upgrade head 2>&1 | tee /tmp/migration.log; then
        log "✅ Migrations completed successfully"
    else
        log "❌ Migrations failed - check /tmp/migration.log"
        log "⚠️  Continuing startup anyway - app may not work correctly"
    fi
else
    log "⏭️  Skipping migrations (SKIP_MIGRATIONS=true)"
fi

if [ "$SKIP_ADMIN_CREATION" != "true" ]; then
    log "Initializing database (creating admin user if not exists)..."
    if python scripts/init_db.py --create-admin 2>&1 | tee /tmp/init_db.log; then
        log "✅ Database initialization completed"
    else
        log "⚠️  Database initialization had issues (admin may already exist)"
    fi
else
    log "⏭️  Skipping admin creation (SKIP_ADMIN_CREATION=true)"
fi

# Start the application with Gunicorn
# Use PORT environment variable if available, default to 8000
PORT="${PORT:-8000}"
log "Starting application with Gunicorn on port $PORT..."

exec gunicorn app.main:app \
    --bind 0.0.0.0:$PORT \
    --workers 4 \
    --worker-class uvicorn.workers.UvicornWorker \
    --timeout 120 \
    --access-logfile - \
    --error-logfile - \
    --log-level warning
EOF

chmod +x "$DEPLOYMENT_DIR/startup.sh"
echo "✓ Startup script created"

echo ""
echo "Step 8: Creating .ftpignore file..."
cat > "$DEPLOYMENT_DIR/.ftpignore" << 'EOF'
__pycache__/
*.pyc
*.pyo
*.pyd
.Python
*.so
*.egg
*.egg-info/
.git/
.gitignore
.vscode/
.idea/
.DS_Store
*.log
.env.local
.env.development
node_modules/
frontend/
temp/
deployment/
EOF
echo "✓ .ftpignore created"

echo ""
echo "Step 9: Deployment package summary..."
echo "-------------------------------------"
echo "Deployment directory: $DEPLOYMENT_DIR"
echo ""
du -sh "$DEPLOYMENT_DIR"
echo ""
echo "Contents:"
ls -la "$DEPLOYMENT_DIR"
echo ""
echo "Frontend static files:"
ls -la "$DEPLOYMENT_DIR/app/client/build" | head -10

echo ""
echo "======================================"
echo "✅ Deployment package ready!"
echo "======================================"
echo ""
echo "Next steps:"
echo "1. Review .env file in deployment directory"
echo "2. Run: ./scripts/deploy_ftp.sh"
echo ""
