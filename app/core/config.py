"""
Application Configuration using Pydantic Settings

Purpose:
    Centralized configuration management with environment variables validation

    Uses Pydantic 2.x BaseSettings for type-safe configuration loading from:
    - Environment variables
    - .env file
    - Default values

AI Context:
    All configuration is loaded at startup and validated by Pydantic.
    Invalid configuration will cause the application to fail at startup.

Usage:
    from app.core.config import settings

    print(settings.DATABASE_URL)
    print(settings.AZURE_AD_CLIENT_ID)
"""

from pydantic_settings import BaseSettings
from pydantic import Field, computed_field
from typing import List
import urllib.parse


class Settings(BaseSettings):
    """
    Application Settings with Pydantic validation

    All settings are loaded from environment variables or .env file.
    Type validation ensures configuration is correct at startup.

    Environment-Specific Behavior:
    - local: DEBUG logging, human-readable logs, SQL query logging
    - development: INFO logging, human-readable logs
    - production: WARNING logging, JSON logs
    """

    # Application Settings
    APP_NAME: str = Field(default="RFP Generation Tool")
    ENVIRONMENT: str = Field(default="local")  # local, development, production
    DEBUG: bool = Field(default=True)

    # Logging Configuration
    LOG_LEVEL: str = Field(default="DEBUG")  # DEBUG, INFO, WARNING, ERROR
    LOG_FORMAT: str = Field(default="human")  # human or json

    # CORS Configuration
    CORS_ORIGINS: List[str] = Field(
        default=["http://localhost:8000", "http://localhost:5173","http://localhost:5174"]
    )

    # Frontend Configuration
    FRONTEND_URL: str = Field(default="http://localhost:5173")

    # Database Configuration (Azure SQL Server)
    DATABASE_SERVER: str = Field(default="localhost")
    DATABASE_PORT: int = Field(default=1433)
    DATABASE_NAME: str = Field(default="rfp_db")
    DATABASE_USER: str = Field(default="sa")
    DATABASE_PASSWORD: str = Field(default="")
    DATABASE_DRIVER: str = Field(default="ODBC Driver 18 for SQL Server")
    DATABASE_TRUST_CERTIFICATE: str = Field(default="no")  # yes for local, no for production/Azure

    @computed_field
    @property
    def DATABASE_URL(self) -> str:
        """
        Build SQL Server connection string for SQLAlchemy

        Format: mssql+pyodbc://user:pass@server:port/database?driver=...&TrustServerCertificate=...

        Returns:
            Properly formatted connection string with URL-encoded components
        """
        # URL encode password to handle special characters
        encoded_password = urllib.parse.quote_plus(self.DATABASE_PASSWORD)
        encoded_user = urllib.parse.quote_plus(self.DATABASE_USER)
        encoded_driver = urllib.parse.quote_plus(self.DATABASE_DRIVER)

        return (
            f"mssql+aioodbc://{encoded_user}:{encoded_password}"
            f"@{self.DATABASE_SERVER}:{self.DATABASE_PORT}/{self.DATABASE_NAME}"
            f"?driver={encoded_driver}"
            f"&TrustServerCertificate={self.DATABASE_TRUST_CERTIFICATE}"
            f"&Encrypt=yes"
        )

    # Azure AD SSO Configuration
    AZURE_AD_CLIENT_ID: str = Field(description="Azure AD Application Client ID")
    AZURE_AD_TENANT_ID: str = Field(description="Azure AD Tenant ID")
    AZURE_AD_AUTHORITY: str = Field(description="Azure AD Authority URL")
    AZURE_AD_AUDIENCE: str = Field(
        default="api://default",
        description="Azure AD Audience for token validation"
    )

    # JWT Token Configuration
    JWT_SECRET_KEY: str = Field(description="Secret key for JWT signing (min 32 chars)")
    JWT_ALGORITHM: str = Field(default="HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=60)  # 1 hour
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(default=7)  # 7 days

    # Test API Configuration (LOCAL DEVELOPMENT ONLY)
    TEST_API_KEY: str = Field(
        default="test-api-key-for-local-development-only",
        description="API key for test token endpoint (local development only)"
    )

    # Azure Storage Configuration (Shared Account)
    AZURE_STORAGE_ACCOUNT: str = Field(
        default="aiportaldenwstg",
        description="Shared Azure Storage account name"
    )
    AZURE_STORAGE_KEY: str = Field(
        default="your-storage-key",
        description="Azure Storage access key"
    )
    AZURE_STORAGE_CONNECTION_STRING: str = Field(
        default="DefaultEndpointsProtocol=https;AccountName=aiportaldenwstg;AccountKey=...",
        description="Full Azure Storage connection string"
    )

    # Container names (project-specific, auto-created on startup)
    AZURE_STORAGE_CONTAINER_TEMPLATES: str = Field(
        default="rfp-evaluation-templates",
        description="Container for document templates"
    )
    AZURE_STORAGE_CONTAINER_DOCUMENTS: str = Field(
        default="rfp-evaluation-documents",
        description="Container for RFP source documents"
    )
    AZURE_STORAGE_CONTAINER_PROPOSALS: str = Field(
        default="rfp-evaluation-proposals",
        description="Container for vendor proposal documents"
    )
    AZURE_STORAGE_CONTAINER_EXPORTS: str = Field(
        default="rfp-evaluation-exports",
        description="Container for exported reports"
    )

    # Azure Service Bus Configuration (for future use)
    AZURE_SERVICEBUS_CONNECTION_STRING: str = Field(
        default="Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=..."
    )
    AZURE_SERVICEBUS_QUEUE_GENERATION: str = Field(default="rfp-generation")
    AZURE_SERVICEBUS_QUEUE_EXPORT: str = Field(default="rfp-export")
    AZURE_SERVICEBUS_QUEUE_NOTIFICATION: str = Field(default="notifications")

    # Azure OpenAI Configuration
    AZURE_OPENAI_ENDPOINT: str = Field(
        default="https://aiportal-d-enw-openai.openai.azure.com/",
        description="Azure OpenAI endpoint URL"
    )
    AZURE_OPENAI_API_KEY: str = Field(
        default="your-api-key",
        description="Azure OpenAI API key"
    )
    AZURE_OPENAI_API_VERSION: str = Field(
        default="2025-01-01-preview",
        description="Azure OpenAI API version"
    )
    AZURE_OPENAI_DEPLOYMENT_GPT4: str = Field(
        default="gpt-4.1-mini",
        description="GPT-4.1 Mini deployment name for eligibility testing"
    )
    AZURE_OPENAI_DEPLOYMENT_GPT35: str = Field(
        default="gpt-35-turbo",
        description="GPT-3.5 Turbo deployment name"
    )

    # Azure AI Search Configuration (for future RAG/semantic search)
    AZURE_AI_SEARCH_ENDPOINT: str = Field(
        default="https://aiportal-d-euw-aisearch.search.windows.net",
        description="Azure AI Search endpoint URL"
    )
    AZURE_AI_SEARCH_API_KEY: str = Field(
        default="your-search-api-key",
        description="Azure AI Search admin API key"
    )

    class Config:
        """Pydantic configuration"""
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"  # Ignore extra fields in .env


# Create settings instance (singleton)
settings = Settings()
