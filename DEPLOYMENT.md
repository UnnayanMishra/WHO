# RFP Evaluation Tool - Deployment Guide

## ✅ Completed Steps

1. **Backend Modified** - Added static file serving for frontend
2. **Frontend Built** - Production build with runtime configuration
3. **Deployment Package Created** - All files packaged in `deployment.zip`
4. **Deployed to Azure** - Successfully deployed via Kudu ZIP Deploy API

## 🔧 Manual Configuration Required (Azure Portal)

### Step 1: Configure Startup Command

1. Go to Azure Portal: https://portal.azure.com
2. Navigate to: **repevaltool-d-enw-webapp01** > **Configuration** > **General settings**
3. Set **Startup Command**: `bash startup.sh`
4. Click **Save**

### Step 2: Configure Environment Variables

Navigate to: **Configuration** > **Application settings**

Add the following application settings:

#### Application Configuration
```
APP_NAME = RFP Evaluation Tool
ENVIRONMENT = production
DEBUG = false
LOG_LEVEL = WARNING
LOG_FORMAT = json
```

#### CORS Configuration
```
CORS_ORIGINS = ["https://repevaltool-d-enw-webapp01.azurewebsites.net"]
```

#### Database Configuration
```
DATABASE_SERVER = aiportal-d-euw-sql.database.windows.net
DATABASE_PORT = 1433
DATABASE_NAME = RFP_EVALUATION_TOOL_DB
DATABASE_USER = aiportal-d-euw-sql-admin
DATABASE_PASSWORD = <your-database-password-here>
DATABASE_DRIVER = ODBC Driver 18 for SQL Server
DATABASE_TRUST_CERTIFICATE = no
```

> **Note**: Get the actual DATABASE_PASSWORD from your `.env.deployment` file or Azure Portal.

#### Azure AD SSO Configuration
```
AZURE_AD_CLIENT_ID = <your-azure-ad-client-id>
AZURE_AD_TENANT_ID = <your-azure-ad-tenant-id>
AZURE_AD_AUTHORITY = https://login.microsoftonline.com/<your-azure-ad-tenant-id>
AZURE_AD_AUDIENCE = api://default
```

> **Note**: Get these values from your `.env.deployment` file or Azure AD App Registration.

#### JWT Token Configuration
```
JWT_SECRET_KEY = <your-jwt-secret-key-here>
JWT_ALGORITHM = HS256
ACCESS_TOKEN_EXPIRE_MINUTES = 60
REFRESH_TOKEN_EXPIRE_DAYS = 7
```

> **Note**: Generate a secure JWT secret key (64+ characters) and store it in `.env.deployment`.
> You can generate one with: `openssl rand -base64 64`

#### Runtime Configuration for Frontend
```
RTRT_APP_BASE_URL = https://repevaltool-d-enw-webapp01.azurewebsites.net
RTRT_APP_ALLOWED_AAD_GROUP = production
RTRT_APP_REDIRECT_URI = https://repevaltool-d-enw-webapp01.azurewebsites.net/login
RTRT_APP_CLIENT_ID = <your-azure-ad-client-id>
RTRT_APP_AUTHORITY = https://login.microsoftonline.com/<your-azure-ad-tenant-id>
RTRT_TARGET_GROUP_ID = (leave empty or set as needed)
```

> **Note**: Use the same Azure AD Client ID and Tenant ID from the Azure AD SSO Configuration above.

Click **Save** after adding all settings.

### Step 3: Restart App Service

1. Go to **Overview** page
2. Click **Restart**
3. Wait for the restart to complete

### Step 4: Run Database Migrations (Kudu Console)

1. Open Kudu Console: https://repevaltool-d-enw-webapp01.scm.azurewebsites.net/DebugConsole
2. Navigate to `/home/site/wwwroot` (should be the default)
3. Run the following commands:

```bash
# Install dependencies
pip install --upgrade pip
pip install -r requirements.txt

# Run database migrations
alembic upgrade head

# Create admin user
python scripts/init_db.py --create-admin
```

**Expected Output:**
- Alembic should show migrations being applied
- init_db.py should create an admin user or indicate it already exists

### Step 5: Verify Deployment

#### Test Health Endpoint
```bash
curl https://repevaltool-d-enw-webapp01.azurewebsites.net/health
```

Expected response:
```json
{
  "status": "healthy",
  "environment": "production",
  "version": "1.0.0"
}
```

#### Test API Documentation
Visit: https://repevaltool-d-enw-webapp01.azurewebsites.net/api/docs

#### Test Frontend
Visit: https://repevaltool-d-enw-webapp01.azurewebsites.net/

#### Test Runtime Config
Visit: https://repevaltool-d-enw-webapp01.azurewebsites.net/server/config.js

Should return:
```javascript
window._env_ = {
    RTRT_APP_BASE_URL: "https://repevaltool-d-enw-webapp01.azurewebsites.net",
    ...
};
```

## 📊 Deployment Architecture

```
Internet
   ↓
Azure App Service (Linux, Python 3.14)
   ├─ Frontend (React SPA served from /app/client/build/)
   ├─ Backend (FastAPI)
   └─ Static Files (/static)
   ↓
Azure SQL Database (RFP_EVALUATION_TOOL_DB)
   └─ Server: aiportal-d-euw-sql.database.windows.net
```

## 🔍 Troubleshooting

### Check Application Logs
1. Go to Azure Portal > App Service
2. Click **Log stream**
3. Watch for startup errors

### Check Deployment Logs
Visit: https://repevaltool-d-enw-webapp01.scm.azurewebsites.net/api/deployments/latest/log

### Common Issues

#### 1. "Frontend not found" error
- Ensure the deployment was successful
- Check that `/home/site/wwwroot/app/client/build/` exists in Kudu console

#### 2. Database connection errors
- Verify DATABASE_SERVER, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD are correct
- Check Azure SQL Server firewall allows Azure services

#### 3. Azure AD authentication not working
- Verify AZURE_AD_CLIENT_ID and AZURE_AD_AUTHORITY are correct
- Check redirect URI is configured in Azure AD app registration

#### 4. 500 Internal Server Error
- Check Log stream for Python errors
- Verify all environment variables are set
- Ensure dependencies installed successfully

#### 5. Startup Timeout (Probe Failed)
- **Symptoms**: "Site startup probe failed after 230 seconds"
- **Cause**: Application takes too long to start (often due to `pip install` or migrations)
- **Fix**:
    1. Set `SKIP_PIP_INSTALL=true` if dependencies are already installed (e.g. by Oryx)
    2. Set `SKIP_MIGRATIONS=true` to run migrations manually via Kudu console instead
    3. Increase `WEBSITES_CONTAINER_START_TIME_LIMIT` to `1800` (30 minutes)

#### 6. ODBC Driver Not Found Error
- **Symptoms**: `Can't open lib 'ODBC Driver 18 for SQL Server' : file not found`
- **Cause**: ODBC Driver 18 is not installed on Azure App Service Linux
- **Fix Options**:
    1. **Use Custom Docker Image** (Recommended): Create a Dockerfile with ODBC driver pre-installed
    2. **Use Azure App Service Extension**: Install via Site Extensions in Azure Portal
    3. **Manual Installation via Kudu**: SSH into the container and install manually (temporary, lost on restart)
    4. **Use pymssql instead**: Alternative Python driver that doesn't require ODBC (requires code changes)

### Advanced Configuration (Environment Variables)

You can control the startup process with these settings:

| Variable | Default | Description |
|----------|---------|-------------|
| `SKIP_PIP_INSTALL` | `false` | Set to `true` to skip `pip install` on startup |
| `SKIP_MIGRATIONS` | `false` | Set to `true` to skip automatic DB migrations |
| `SKIP_DB_INIT` | `false` | Set to `true` to skip admin user creation |
| `PORT` | `8000` | Port to bind the application to |

## 🔄 Redeployment Process

To redeploy after making changes:

```bash
# 1. Make your code changes
# 2. Rebuild deployment package
./scripts/prepare_deployment.sh

# 3. Deploy via Kudu API
./scripts/deploy_zip.sh

# 4. Restart app service in Azure Portal
```

## 📝 Admin User Credentials

After running `init_db.py --create-admin`, the default admin user will be:
- **Email**: Check the script output or database
- **Password**: Set during initialization

**IMPORTANT**: Change the admin password immediately after first login!

## 🔐 Security Checklist

- ✅ JWT_SECRET_KEY is unique and secure (64+ characters)
- ✅ DATABASE_TRUST_CERTIFICATE set to "no" for production
- ✅ DEBUG set to "false"
- ✅ CORS_ORIGINS restricted to production domain only
- ⚠️ Database password should be rotated regularly
- ⚠️ Consider moving secrets to Azure Key Vault

## 📞 Support

For issues, check:
1. Application logs (Azure Portal > Log stream)
2. Deployment logs (Kudu deployment API)
3. Database connection (Azure SQL Server query editor)

---

**Deployment Date**: 2025-11-19
**Deployed By**: Deployment automation script
**App Service**: repevaltool-d-enw-webapp01
**Database**: RFP_EVALUATION_TOOL_DB @ aiportal-d-euw-sql.database.windows.net
