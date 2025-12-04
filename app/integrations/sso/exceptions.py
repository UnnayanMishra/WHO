"""
SSO Exception Classes

Purpose:
    Custom exceptions for SSO authentication failures

    Provides specific error types for:
    - Token validation failures
    - SSO service unavailability
    - Missing or invalid claims
    - User information extraction errors

AI Context:
    These exceptions are caught by FastAPI exception handlers
    and converted to appropriate HTTP error responses.

Usage:
    from app.integrations.sso.exceptions import SSOValidationError

    raise SSOValidationError("Invalid token signature")
"""


class SSOValidationError(Exception):
    """
    Raised when SSO token validation fails

    Scenarios:
    - Invalid token signature
    - Expired token
    - Missing required claims
    - Invalid issuer or audience
    - Token from wrong tenant

    AI Notes:
        This is caught by exception handlers and returns 401 Unauthorized
        Always includes detailed error message for logging
    """
    pass


class SSOServiceUnavailableError(Exception):
    """
    Raised when SSO service (Azure AD) is unreachable

    Scenarios:
    - Cannot fetch public keys from Microsoft
    - Network timeout
    - Microsoft endpoint down

    AI Notes:
        This is caught by exception handlers and returns 503 Service Unavailable
        Indicates temporary issue, client should retry
    """
    pass


class SSOClaimsMissingError(SSOValidationError):
    """
    Raised when required claims are missing from token

    Scenarios:
    - Email claim missing
    - Name claims missing
    - Object ID missing
    - Required role claims absent

    AI Notes:
        Subclass of SSOValidationError (also returns 401)
        Indicates malformed token from Azure AD
    """
    pass


class SSOUserInfoError(Exception):
    """
    Raised when user information cannot be extracted from token

    Scenarios:
    - Email format invalid
    - Name parsing fails
    - Unexpected claim structure

    AI Notes:
        Different from validation error - token is valid but unusable
        May indicate Azure AD configuration issue
    """
    pass
