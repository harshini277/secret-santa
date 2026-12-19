"""Cognito JWT claim extraction helpers for API Gateway HTTP API (v2) and REST API events."""

from __future__ import annotations

from typing import Any, Mapping

from .models import AuthenticationError, is_reserved_id


def extract_authenticated_user_id(event: Mapping[str, Any]) -> str:
    """Extract the verified Cognito subject (`sub`) from an API Gateway authorizer context.

    Never reads or trusts `giver_id` or `user_id` from request bodies, headers,
    or query string parameters. Rejects reserved internal sentinel identifiers.
    """
    request_context = event.get("requestContext")
    if not isinstance(request_context, Mapping):
        raise AuthenticationError("Missing API Gateway request context.")

    authorizer = request_context.get("authorizer")
    if not isinstance(authorizer, Mapping):
        raise AuthenticationError("Missing Cognito JWT authorizer context.")

    # API Gateway HTTP API v2 format: requestContext.authorizer.jwt.claims.sub
    jwt_section = authorizer.get("jwt")
    claims: Any = None
    if isinstance(jwt_section, Mapping):
        claims = jwt_section.get("claims")

    # Fallback for REST API / custom test authorizer mapping: requestContext.authorizer.claims.sub
    if not isinstance(claims, Mapping):
        claims = authorizer.get("claims")

    if not isinstance(claims, Mapping):
        raise AuthenticationError("Missing verified JWT claims.")

    sub = claims.get("sub") or claims.get("cognito:username")
    if not isinstance(sub, str) or not sub.strip():
        raise AuthenticationError("Verified JWT claim 'sub' is missing.")

    cleaned = sub.strip()
    if is_reserved_id(cleaned):
        raise AuthenticationError("Authenticated subject uses a reserved identifier.")

    return cleaned
