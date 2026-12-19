"""Shared pytest fixtures and in-memory UserRepository test double."""

from dataclasses import replace
from pathlib import Path
import sys
from typing import Any, Dict, Optional

import pytest

FUNCTIONS_DIR = Path(__file__).resolve().parents[2]
if str(FUNCTIONS_DIR) not in sys.path:
    sys.path.insert(0, str(FUNCTIONS_DIR))

from auth.exceptions import ConflictError, NotFoundError  # noqa: E402
from auth.models import UserProfile  # noqa: E402
from auth.profile_service import ProfileService  # noqa: E402


class InMemoryUserRepository:
    """Deterministic in-memory Users table test double."""

    def __init__(self) -> None:
        self.items: Dict[str, UserProfile] = {}
        self.raw_writes: Dict[str, Dict[str, Any]] = {}

    def get_user(self, user_id: str) -> Optional[UserProfile]:
        return self.items.get(user_id)

    def create_user(self, profile: UserProfile) -> UserProfile:
        if profile.user_id in self.items:
            raise ConflictError("User profile already exists.")
        self.items[profile.user_id] = profile
        self.raw_writes[profile.user_id] = profile.to_dict()
        return profile

    def update_user(
        self,
        user_id: str,
        *,
        name: Optional[str] = None,
        city: Optional[str] = None,
        email: Optional[str] = None,
        updated_at: str,
    ) -> UserProfile:
        existing = self.items.get(user_id)
        if existing is None:
            raise NotFoundError("User profile not found.")
        updated = replace(
            existing,
            name=name if name is not None else existing.name,
            city=city if city is not None else existing.city,
            email=email if email else existing.email,
            updated_at=updated_at,
        )
        self.items[user_id] = updated
        self.raw_writes[user_id] = updated.to_dict()
        return updated


@pytest.fixture
def user_repo() -> InMemoryUserRepository:
    return InMemoryUserRepository()


@pytest.fixture
def profile_service(user_repo: InMemoryUserRepository) -> ProfileService:
    timestamps = iter(
        [
            "2026-12-18T10:00:00Z",
            "2026-12-18T10:05:00Z",
            "2026-12-18T10:10:00Z",
            "2026-12-18T10:15:00Z",
        ]
    )
    return ProfileService(user_repo, clock=lambda: next(timestamps, "2026-12-18T12:00:00Z"))


def make_http_event(
    method: str,
    path: str = "/profile",
    *,
    sub: Optional[str] = "cognito-user-123",
    email: Optional[str] = "clara@northpole.example",
    name: Optional[str] = "Clara Claus",
    custom_city: Optional[str] = None,
    token_use: str = "id",
    body: Optional[Any] = None,
    query_params: Optional[Dict[str, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    include_authorizer: bool = True,
) -> Dict[str, Any]:
    event: Dict[str, Any] = {
        "rawPath": path,
        "headers": headers or {"content-type": "application/json"},
        "requestContext": {
            "http": {"method": method, "path": path},
        },
    }
    if query_params is not None:
        event["queryStringParameters"] = query_params
    if body is not None:
        event["body"] = body

    if include_authorizer:
        claims: Dict[str, Any] = {"token_use": token_use}
        if sub is not None:
            claims["sub"] = sub
        if email is not None:
            claims["email"] = email
        if name is not None:
            claims["name"] = name
        if custom_city is not None:
            claims["custom:city"] = custom_city
        event["requestContext"]["authorizer"] = {"jwt": {"claims": claims}}
    return event
