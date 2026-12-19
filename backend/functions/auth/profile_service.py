"""Business logic for reading, auto-provisioning, and updating user profiles."""

from datetime import datetime, timezone
from typing import Any, Callable, Optional

from .config import Settings, get_settings
from .exceptions import ConflictError
from .models import AuthenticatedUser, UserProfile
from .repository import UserRepositoryProtocol
from .validators import parse_json_body, validate_profile_update


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class ProfileService:
    """Orchestrates authenticated user profile operations.

    All operations are strictly scoped to `user.user_id` derived from verified
    Cognito JWT claims.
    """

    def __init__(
        self,
        repository: UserRepositoryProtocol,
        *,
        settings: Optional[Settings] = None,
        clock: Callable[[], str] = _utc_now_iso,
    ) -> None:
        self._repository = repository
        self._settings = settings or get_settings()
        self._clock = clock

    def get_profile(self, user: AuthenticatedUser) -> UserProfile:
        """Return the authenticated user's profile, creating it on first access."""
        existing = self._repository.get_user(user.user_id)
        if existing is not None:
            return existing

        now = self._clock()
        initial_profile = UserProfile(
            user_id=user.user_id,
            email=user.email,
            name=user.name or "Secret Santa Participant",
            city=user.city,
            created_at=now,
            updated_at=now,
        )
        try:
            return self._repository.create_user(initial_profile)
        except ConflictError:
            # Concurrent first-access request created the profile first; return it.
            reread = self._repository.get_user(user.user_id)
            if reread is not None:
                return reread
            raise

    def update_profile(
        self,
        user: AuthenticatedUser,
        raw_body: Any,
        *,
        is_base64_encoded: bool = False,
    ) -> UserProfile:
        """Validate and apply updates strictly to the authenticated user's profile."""
        payload = parse_json_body(
            raw_body,
            is_base64_encoded=is_base64_encoded,
            settings=self._settings,
        )
        updates = validate_profile_update(payload, settings=self._settings)

        existing = self._repository.get_user(user.user_id)
        now = self._clock()

        if existing is None:
            initial_profile = UserProfile(
                user_id=user.user_id,
                email=user.email,
                name=updates.name if updates.name is not None else (user.name or "Secret Santa Participant"),
                city=updates.city if updates.city is not None else user.city,
                created_at=now,
                updated_at=now,
            )
            try:
                return self._repository.create_user(initial_profile)
            except ConflictError:
                # Fall through to conditional update if created concurrently.
                pass

        return self._repository.update_user(
            user.user_id,
            name=updates.name,
            city=updates.city,
            email=user.email if user.email else None,
            updated_at=now,
        )
