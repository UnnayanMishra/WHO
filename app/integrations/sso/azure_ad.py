"""
Azure AD SSO Token Validator

Purpose:
    Validates Azure AD ID tokens from frontend MSAL authentication

    Handles:
    - Fetching Microsoft public signing keys (JWKS)
    - Validating token signature with RS256
    - Verifying token claims (issuer, audience, expiration)
    - Extracting user information (email, name, object_id, roles)
    - Caching public keys to reduce API calls

Dependencies:
    - httpx: Async HTTP client for fetching JWKS
    - python-jose: JWT validation with RS256
    - app.core.config: Azure AD configuration

AI Context:
    This is the BRIDGE between frontend MSAL and backend authentication.
    Frontend sends Azure AD ID token → We validate it → Create custom JWT.

    Microsoft Token Validation Flow:
    1. Get public keys from Microsoft JWKS endpoint
    2. Decode token header to find key ID (kid)
    3. Validate signature using matching public key
    4. Verify claims (issuer, audience, expiration, tenant)
    5. Extract user info from claims

Key Patterns:
    - Public keys cached for 24 hours (Microsoft rotates occasionally)
    - Uses RS256 algorithm (Azure AD standard)
    - Validates issuer matches our tenant
    - Extracts roles from token claims if present

Testing:
    See tests/unit/test_azure_ad_validator.py for mock token examples
    Use fixtures/azure_ad_tokens.json for test data
"""

from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta
import logging
import httpx
from jose import jwt, JWTError, jwk
from jose.utils import base64url_decode

from app.core.config import settings
from app.integrations.sso.exceptions import (
    SSOValidationError,
    SSOServiceUnavailableError,
    SSOClaimsMissingError,
    SSOUserInfoError
)

logger = logging.getLogger("rfp_tool.sso.azure_ad")


class AzureADValidator:
    """
    Azure AD token validator with public key caching

    Responsibilities:
        - Fetch and cache Microsoft public signing keys
        - Validate Azure AD ID token signatures
        - Verify all required claims
        - Extract user information for database lookup
        - Handle errors gracefully with detailed logging

    Usage:
        validator = AzureADValidator()
        user_info = await validator.validate_token(id_token)
        # Returns: {"email": "...", "first_name": "...", "last_name": "...", "object_id": "...", "roles": [...]}

    AI Notes:
        - Singleton pattern recommended (cache public keys across requests)
        - Public keys cached for 24 hours (configurable)
        - Comprehensive logging in local environment
        - All validation failures raise SSOValidationError
    """

    def __init__(self):
        """
        Initialize Azure AD validator

        Why:
            Sets up HTTP client for JWKS fetching
            Initializes cache for public keys
            Configures logging based on environment

        AI Notes:
            - Uses httpx AsyncClient (must be closed properly)
            - Cache starts empty, populated on first request
            - JWKS endpoint URL constructed from tenant ID
        """
        self.tenant_id = settings.AZURE_AD_TENANT_ID
        self.client_id = settings.AZURE_AD_CLIENT_ID
        self.authority = settings.AZURE_AD_AUTHORITY

        # Microsoft JWKS endpoint for our tenant
        # Why: Contains public keys to validate token signatures
        self.jwks_uri = f"https://login.microsoftonline.com/{self.tenant_id}/discovery/v2.0/keys"

        # Expected issuer in token claims
        # Why: Ensures token came from our Azure AD tenant
        self.expected_issuer = f"https://login.microsoftonline.com/{self.tenant_id}/v2.0"

        # Cache for public keys
        # Why: Avoid fetching keys on every request (Microsoft rate limits)
        self._public_keys: Optional[List[Dict[str, Any]]] = None
        self._keys_cache_time: Optional[datetime] = None
        self._keys_cache_ttl = timedelta(hours=24)  # Microsoft rotates keys occasionally

        # HTTP client for JWKS fetching
        self.http_client = httpx.AsyncClient(timeout=10.0)

        if settings.ENVIRONMENT == "local":
            logger.debug(
                "Azure AD validator initialized",
                extra={
                    "tenant_id": self.tenant_id,
                    "client_id": self.client_id,
                    "jwks_uri": self.jwks_uri,
                    "expected_issuer": self.expected_issuer
                }
            )

    async def close(self):
        """
        Close HTTP client

        Why:
            Cleanup resources when application shuts down
            Prevents connection leak warnings

        AI Notes:
            Call this in FastAPI shutdown event
            Example: @app.on_event("shutdown")
        """
        await self.http_client.aclose()
        logger.info("Azure AD validator closed")

    async def get_signing_keys(self, force_refresh: bool = False) -> List[Dict[str, Any]]:
        """
        Fetch public signing keys from Microsoft JWKS endpoint

        Why:
            Azure AD signs tokens with RS256 (asymmetric)
            We need public keys to verify signatures
            Keys are cached to reduce API calls

        Args:
            force_refresh: Bypass cache and fetch fresh keys

        Returns:
            List of public key dictionaries from JWKS

        Raises:
            SSOServiceUnavailableError: If JWKS endpoint is unreachable

        AI Notes:
            - Keys cached for 24 hours (Microsoft rotates occasionally)
            - Each key has 'kid' (key ID) to match token header
            - Cache invalidated on force_refresh or TTL expiry
            - Logs cache hits/misses in local environment

        JWKS Response Structure:
            {
                "keys": [
                    {
                        "kty": "RSA",
                        "use": "sig",
                        "kid": "key-id-here",
                        "n": "modulus...",
                        "e": "exponent..."
                    }
                ]
            }
        """
        # Check cache first
        now = datetime.utcnow()
        cache_valid = (
            self._public_keys is not None
            and self._keys_cache_time is not None
            and (now - self._keys_cache_time) < self._keys_cache_ttl
        )

        if cache_valid and not force_refresh:
            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "Using cached public keys",
                    extra={
                        "cache_age_seconds": (now - self._keys_cache_time).total_seconds(),
                        "keys_count": len(self._public_keys)
                    }
                )
            return self._public_keys

        # Fetch fresh keys from Microsoft
        try:
            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "Fetching public keys from Microsoft",
                    extra={
                        "jwks_uri": self.jwks_uri,
                        "reason": "force_refresh" if force_refresh else "cache_expired"
                    }
                )

            response = await self.http_client.get(self.jwks_uri)
            response.raise_for_status()

            jwks = response.json()
            keys = jwks.get("keys", [])

            if not keys:
                logger.error(
                    "JWKS endpoint returned no keys",
                    extra={"jwks_uri": self.jwks_uri, "response": jwks}
                )
                raise SSOServiceUnavailableError("No signing keys available from Microsoft")

            # Update cache
            self._public_keys = keys
            self._keys_cache_time = now

            logger.info(
                "Public keys fetched and cached",
                extra={
                    "keys_count": len(keys),
                    "cache_ttl_hours": self._keys_cache_ttl.total_seconds() / 3600
                }
            )

            return keys

        except httpx.HTTPStatusError as e:
            logger.error(
                "Failed to fetch public keys - HTTP error",
                extra={
                    "status_code": e.response.status_code,
                    "jwks_uri": self.jwks_uri,
                    "error": str(e)
                },
                exc_info=True
            )
            raise SSOServiceUnavailableError(f"Cannot fetch signing keys: HTTP {e.response.status_code}")

        except httpx.RequestError as e:
            logger.error(
                "Failed to fetch public keys - Network error",
                extra={
                    "jwks_uri": self.jwks_uri,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise SSOServiceUnavailableError(f"Cannot reach Microsoft JWKS endpoint: {str(e)}")

        except Exception as e:
            logger.error(
                "Failed to fetch public keys - Unexpected error",
                extra={
                    "jwks_uri": self.jwks_uri,
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise SSOServiceUnavailableError(f"Unexpected error fetching signing keys: {str(e)}")

    async def validate_token(self, id_token: str) -> Dict[str, Any]:
        """
        Validate Azure AD ID token and extract user information

        Validation Steps:
        1. Decode token header (without verification) to get key ID (kid)
        2. Fetch public keys from Microsoft JWKS endpoint
        3. Find matching public key by kid
        4. Verify token signature using public key (RS256)
        5. Validate claims (issuer, audience, expiration, tenant)
        6. Extract user information (email, name, object_id, roles)

        Args:
            id_token: Azure AD ID token from frontend MSAL

        Returns:
            Dictionary with user information:
            {
                "email": "user@who.int",
                "first_name": "John",
                "last_name": "Doe",
                "azure_ad_object_id": "uuid",
                "roles": ["admin"] (optional, from token claims)
            }

        Raises:
            SSOValidationError: If token is invalid, expired, or malformed
            SSOServiceUnavailableError: If cannot fetch public keys
            SSOClaimsMissingError: If required claims missing
            SSOUserInfoError: If cannot extract user info

        AI Notes:
            - This is the MAIN entry point for SSO validation
            - Called by AuthService.authenticate_azure_ad()
            - Comprehensive logging at each validation step
            - All failures are logged with context for debugging

        Token Claims We Validate:
            - iss (issuer): Must match our tenant
            - aud (audience): Must match our client ID
            - exp (expiration): Must be in future
            - tid (tenant ID): Must match our tenant
            - oid (object ID): User's Azure AD object ID
            - email or preferred_username: User email
            - given_name, family_name: User name
            - roles (optional): User roles from Azure AD
        """
        try:
            # Step 1: Decode header to get key ID (kid)
            # Why: Need kid to find matching public key
            unverified_header = jwt.get_unverified_header(id_token)
            kid = unverified_header.get("kid")

            if not kid:
                logger.warning(
                    "Token missing key ID (kid) in header",
                    extra={"header": unverified_header}
                )
                raise SSOValidationError("Token header missing 'kid' claim")

            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "Token header decoded",
                    extra={
                        "kid": kid,
                        "alg": unverified_header.get("alg"),
                        "typ": unverified_header.get("typ")
                    }
                )

            # Step 2: Get public keys
            public_keys = await self.get_signing_keys()

            # Step 3: Find matching public key by kid
            matching_key = None
            for key in public_keys:
                if key.get("kid") == kid:
                    matching_key = key
                    break

            if not matching_key:
                logger.warning(
                    "No matching public key found for token",
                    extra={
                        "token_kid": kid,
                        "available_kids": [k.get("kid") for k in public_keys]
                    }
                )
                # Try refreshing keys once (maybe Microsoft rotated)
                logger.info("Refreshing public keys and retrying")
                public_keys = await self.get_signing_keys(force_refresh=True)

                for key in public_keys:
                    if key.get("kid") == kid:
                        matching_key = key
                        break

                if not matching_key:
                    raise SSOValidationError(f"No public key found for kid: {kid}")

            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "Matching public key found",
                    extra={"kid": kid, "key_type": matching_key.get("kty")}
                )

            # Step 4: Verify token signature
            # Why: Ensures token actually came from Microsoft
            try:
                # Decode and verify token
                # python-jose handles RS256 verification with public key
                payload = jwt.decode(
                    id_token,
                    matching_key,
                    algorithms=["RS256"],
                    audience=self.client_id,
                    issuer=self.expected_issuer,
                    options={
                        "verify_signature": True,
                        "verify_exp": True,
                        "verify_aud": True,
                        "verify_iss": True
                    }
                )

                if settings.ENVIRONMENT == "local":
                    logger.debug(
                        "Token signature verified",
                        extra={
                            "sub": payload.get("sub"),
                            "oid": payload.get("oid"),
                            "email": payload.get("email") or payload.get("preferred_username"),
                            "exp": payload.get("exp"),
                            "iat": payload.get("iat")
                        }
                    )

            except JWTError as e:
                logger.warning(
                    "Token signature verification failed",
                    extra={
                        "error": str(e),
                        "error_type": type(e).__name__,
                        "kid": kid
                    }
                )
                raise SSOValidationError(f"Invalid token signature: {str(e)}")

            # Step 5: Validate tenant ID
            # Why: Ensure token is from OUR Azure AD tenant
            token_tenant_id = payload.get("tid")
            if token_tenant_id != self.tenant_id:
                logger.warning(
                    "Token tenant ID mismatch",
                    extra={
                        "expected": self.tenant_id,
                        "actual": token_tenant_id
                    }
                )
                raise SSOValidationError(f"Token from wrong tenant: {token_tenant_id}")

            # Step 6: Extract user information
            user_info = self._extract_user_info(payload)

            logger.info(
                "Azure AD token validated successfully",
                extra={
                    "email": user_info.get("email"),
                    "azure_ad_object_id": user_info.get("azure_ad_object_id"),
                    "has_roles": bool(user_info.get("roles"))
                }
            )

            return user_info

        except (SSOValidationError, SSOServiceUnavailableError, SSOClaimsMissingError, SSOUserInfoError):
            # Re-raise our custom exceptions
            raise

        except Exception as e:
            logger.error(
                "Unexpected error validating token",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__
                },
                exc_info=True
            )
            raise SSOValidationError(f"Token validation failed: {str(e)}")

    def _extract_user_info(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        Extract user information from validated token payload

        Why separate method:
            - Easier to test user info extraction in isolation
            - Clear separation of validation vs extraction logic
            - Can handle different claim structures

        Args:
            payload: Validated JWT payload from Azure AD

        Returns:
            Dictionary with user information for database lookup

        Raises:
            SSOClaimsMissingError: If required claims missing
            SSOUserInfoError: If claims present but invalid format

        AI Notes:
            - Email can be in 'email' or 'preferred_username' claim
            - Name can be in 'name' or split 'given_name'/'family_name'
            - Object ID is in 'oid' claim (unique user identifier)
            - Roles are optional, extracted from 'roles' claim array

        Azure AD Token Claims:
            Required:
            - oid: Object ID (unique user ID in Azure AD)
            - email OR preferred_username: User email
            - name OR (given_name AND family_name): User full name

            Optional:
            - roles: Array of role names from Azure AD
        """
        try:
            # Extract object ID (required)
            object_id = payload.get("oid")
            if not object_id:
                logger.warning(
                    "Token missing object ID (oid)",
                    extra={"available_claims": list(payload.keys())}
                )
                raise SSOClaimsMissingError("Token missing 'oid' claim")

            # Extract email (required)
            # Azure AD can use 'email' or 'preferred_username'
            email = payload.get("email") or payload.get("preferred_username")
            if not email:
                logger.warning(
                    "Token missing email",
                    extra={"available_claims": list(payload.keys())}
                )
                raise SSOClaimsMissingError("Token missing 'email' or 'preferred_username' claim")

            # Validate email format
            if "@" not in email:
                logger.warning(
                    "Invalid email format",
                    extra={"email": email}
                )
                raise SSOUserInfoError(f"Invalid email format: {email}")

            # Extract name
            # Try 'name' first, then fall back to 'given_name' + 'family_name'
            full_name = payload.get("name")
            if full_name:
                # Split full name into first and last
                name_parts = full_name.strip().split(None, 1)
                first_name = name_parts[0] if len(name_parts) > 0 else ""
                last_name = name_parts[1] if len(name_parts) > 1 else ""
            else:
                # Use given_name and family_name
                first_name = payload.get("given_name", "")
                last_name = payload.get("family_name", "")

            if not first_name or not last_name:
                logger.warning(
                    "Token missing name information",
                    extra={
                        "name": payload.get("name"),
                        "given_name": payload.get("given_name"),
                        "family_name": payload.get("family_name")
                    }
                )
                raise SSOClaimsMissingError("Token missing name claims")

            # Extract roles (optional)
            # Azure AD can include roles in 'roles' claim as array
            roles = payload.get("roles", [])
            if not isinstance(roles, list):
                roles = [roles] if roles else []

            user_info = {
                "email": email.lower(),  # Normalize to lowercase
                "first_name": first_name.strip(),
                "last_name": last_name.strip(),
                "azure_ad_object_id": object_id,
                "roles": roles
            }

            if settings.ENVIRONMENT == "local":
                logger.debug(
                    "User info extracted from token",
                    extra=user_info
                )

            return user_info

        except (SSOClaimsMissingError, SSOUserInfoError):
            # Re-raise our custom exceptions
            raise

        except Exception as e:
            logger.error(
                "Error extracting user info from token",
                extra={
                    "error": str(e),
                    "error_type": type(e).__name__,
                    "available_claims": list(payload.keys())
                },
                exc_info=True
            )
            raise SSOUserInfoError(f"Cannot extract user info: {str(e)}")


# Global validator instance (singleton pattern)
# Why: Reuse HTTP client and cache public keys across requests
azure_ad_validator = AzureADValidator()
