#!/bin/bash
# Azure App Service Zip Deploy
# Uses Kudu REST API for deployment (more reliable than FTP)

set -e

echo "======================================"
echo "RFP Evaluation Tool - Zip Deployment"
echo "======================================"

# Get script and project directories
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEPLOYMENT_DIR="$PROJECT_ROOT/deployment"
ENV_FILE="$PROJECT_ROOT/.env.deployment"

# Load deployment credentials from .env.deployment
if [ ! -f "$ENV_FILE" ]; then
    echo ""
    echo "❌ Error: .env.deployment file not found!"
    echo ""
    echo "Please create .env.deployment file with your credentials:"
    echo "  cp .env.deployment.example .env.deployment"
    echo "  # Then edit .env.deployment with your actual credentials"
    echo ""
    exit 1
fi

# Load environment variables
source "$ENV_FILE"

# Configuration from environment
APP_NAME="${AZURE_APP_NAME}"
DEPLOYMENT_USER="${AZURE_DEPLOYMENT_USER}"
DEPLOYMENT_PASS="${AZURE_DEPLOYMENT_PASS}"
KUDU_URL="https://${APP_NAME}.scm.azurewebsites.net/api/zipdeploy"

# Check if deployment directory exists
if [ ! -d "$DEPLOYMENT_DIR" ]; then
    echo "❌ Error: Deployment directory not found!"
    echo "Please run: ./scripts/prepare_deployment.sh first"
    exit 1
fi

echo ""
echo "Step 1: Creating zip package..."
cd "$DEPLOYMENT_DIR"
zip -r "$PROJECT_ROOT/deployment.zip" . -x "*.git*" -x "*__pycache__*" -x "*.pyc" -x "*.DS_Store"
cd "$PROJECT_ROOT"

ZIP_SIZE=$(du -h deployment.zip | cut -f1)
echo "✓ Package created: deployment.zip ($ZIP_SIZE)"

echo ""
echo "Step 2: Deploying to Azure App Service via Kudu API..."
echo "This may take 2-5 minutes..."

# Deploy using Kudu REST API
curl -X POST \
  -u "$DEPLOYMENT_USER:$DEPLOYMENT_PASS" \
  --data-binary @deployment.zip \
  -H "Content-Type: application/zip" \
  "$KUDU_URL" \
  -w "\nHTTP Status: %{http_code}\n" \
  --progress-bar

echo ""
echo "✓ Deployment initiated"

echo ""
echo "Step 3: Waiting for deployment to complete..."
sleep 10

# Check deployment status
DEPLOYMENT_STATUS=$(curl -s -u "$DEPLOYMENT_USER:$DEPLOYMENT_PASS" \
  "https://${APP_NAME}.scm.azurewebsites.net/api/deployments/latest")

echo "Deployment status:"
echo "$DEPLOYMENT_STATUS" | python3 -m json.tool 2>/dev/null || echo "$DEPLOYMENT_STATUS"

echo ""
echo "======================================"
echo "✅ Deployment Complete!"
echo "======================================"
echo ""
echo "Next Steps:"
echo "----------"
echo "1. Check deployment logs:"
echo "   https://${APP_NAME}.scm.azurewebsites.net/api/deployments/latest/log"
echo ""
echo "2. Configure startup command in Azure Portal:"
echo "   bash startup.sh"
echo ""
echo "3. Set environment variables in Azure Portal (Configuration > Application settings)"
echo ""
echo "4. Restart the app service"
echo ""
echo "5. Run database migrations via Kudu console:"
echo "   https://${APP_NAME}.scm.azurewebsites.net/DebugConsole"
echo "   cd /home/site/wwwroot"
echo "   alembic upgrade head"
echo "   python scripts/init_db.py --create-admin"
echo ""
echo "6. Test the application:"
echo "   https://${APP_NAME}.azurewebsites.net/health"
echo ""
