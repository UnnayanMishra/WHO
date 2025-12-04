"""
SSO Integration Package

Purpose:
    Single Sign-On integrations for authentication

    Currently supports:
    - Azure AD SSO (Microsoft MSAL)

    Future providers can be added here:
    - Google Workspace
    - Okta
    - Auth0

AI Context:
    This package handles external SSO validation.
    After validation, we create our own JWT tokens.

Usage:
    from app.integrations.sso import azure_ad_validator

    user_info = await azure_ad_validator.validate_token(id_token)
"""

from app.integrations.sso.azure_ad import AzureADValidator, azure_ad_validator
from app.integrations.sso.exceptions import (
    SSOValidationError,
    SSOServiceUnavailableError,
    SSOClaimsMissingError,
    SSOUserInfoError
)

__all__ = [
    "AzureADValidator",
    "azure_ad_validator",
    "SSOValidationError",
    "SSOServiceUnavailableError",
    "SSOClaimsMissingError",
    "SSOUserInfoError",
]
