"""Cognito JWT authorizer claim extraction for API Gateway HTTP API."""

from typing import Any, Mapping

from .exceptions import UnauthorizedError
from .models import AuthenticatedUser


def extract_authenticated_user(event: Mapping[str, Any]) -> AuthenticatedUser:
    """Extract the verified Cognito user solely from API Gateway authorizer claims.

    Supports HTTP API v2 (`requestContext.authorizer.jwt.claims`) and REST/v1
    authorizer fallback (`requestContext.authorizer.claims`). Never reads user
    identity from request body, query parameters, path parameters, or headers.
    """
    if not isinstance(event, Mapping):
        raise UnauthorizedError("Invalid request event.")

    request_context = event.get("requestContext")
    if not isinstance(request_context, Mapping):
        raise UnauthorizedError("Missing request context from API Gateway authorizer.")

    authorizer = request_context.get("authorizer")
    if not isinstance(authorizer, Mapping):
        raise UnauthorizedError("Missing authorizer context.")

    jwt_block = authorizer.get("jwt")
    claims = jwt_block.get("claims") if isinstance(jwt_block, Mapping) else authorizer.get("claims")
    if not isinstance(claims, Mapping):
        raise UnauthorizedError("Missing verified Cognito JWT claims.")

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        raise UnauthorizedError("Cognito JWT 'sub' claim is required.")

    # Reject empty or malformed token-use if Cognito explicitly included it and it's invalid
    token_use = claims.get("token_use")
    if token_use is not None and str(token_use).strip() not in ("id", "access", ""):
        raise UnauthorizedError("Unsupported Cognito token type.")

    email = str(claims.get("email") or "").strip()
    raw_name = (
        claims.get("name")
        or claims.get("preferred_username")
        or claims.get("cognito:username")
        or (email.split("@")[0] if "@" in email else "")
        or "Secret Santa Participant"
    )
    name = str(raw_name).strip()
    city = str(claims.get("custom:city") or "").strip()

    return AuthenticatedUser(
        user_id=sub,
        email=email,
        name=name,
        city=city,
    )
