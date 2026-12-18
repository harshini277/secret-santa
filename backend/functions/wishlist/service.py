"""Business logic for wishlist creation, updates, and privacy-preserving reads."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Callable, Optional

try:
    from .errors import ConflictError, ForbiddenError, NotFoundError
    from .repository import WishlistRepository
    from .validation import ValidatedWishlistPayload
except ImportError:  # pragma: no cover
    from errors import ConflictError, ForbiddenError, NotFoundError
    from repository import WishlistRepository
    from validation import ValidatedWishlistPayload


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _serialize_wishlist(item: dict[str, Any]) -> dict[str, Any]:
    """Serialize a DynamoDB wishlist item without leaking internal keys or userId."""
    return {
        "eventId": item["eventId"],
        "giftPreferences": list(item.get("giftPreferences", [])),
        "hobbies": list(item.get("hobbies", [])),
        "interests": list(item.get("interests", [])),
        "notes": str(item.get("notes", "")),
        "version": int(item.get("version", 1)),
        "createdAt": item["createdAt"],
        "updatedAt": item["updatedAt"],
    }


class WishlistService:
    """Enforces wishlist privacy, ownership, and event lifecycle rules."""

    def __init__(
        self,
        repository: WishlistRepository,
        now_fn: Callable[[], str] = _utc_now_iso,
    ) -> None:
        self._repo = repository
        self._now = now_fn

    def _require_event_and_active_participant(
        self, event_id: str, user_id: str
    ) -> dict[str, Any]:
        event = self._repo.get_event(event_id)
        if event is None:
            raise NotFoundError("Event not found.")

        participant = self._repo.get_participant(event_id, user_id)
        if participant is None:
            raise ForbiddenError("You are not a participant in this event.")
        if participant.get("status") != "ACTIVE":
            raise ForbiddenError("Withdrawn participants cannot access or modify wishlists.")
        return event

    def create_wishlist(
        self,
        event_id: str,
        user_id: str,
        payload: ValidatedWishlistPayload,
    ) -> dict[str, Any]:
        event = self._require_event_and_active_participant(event_id, user_id)
        if event.get("status") == "COMPLETED":
            raise ConflictError("Cannot create a wishlist for a completed event.")

        now = self._now()
        created = self._repo.create_wishlist(
            {
                "eventId": event_id,
                "userId": user_id,
                "giftPreferences": payload.gift_preferences,
                "hobbies": payload.hobbies,
                "interests": payload.interests,
                "notes": payload.notes,
                "version": 1,
                "createdAt": now,
                "updatedAt": now,
            }
        )
        return {"wishlist": _serialize_wishlist(created)}

    def update_wishlist(
        self,
        event_id: str,
        user_id: str,
        payload: ValidatedWishlistPayload,
    ) -> dict[str, Any]:
        event = self._require_event_and_active_participant(event_id, user_id)
        if event.get("status") == "COMPLETED":
            raise ConflictError("Cannot update a wishlist for a completed event.")

        updated = self._repo.update_wishlist(
            event_id=event_id,
            user_id=user_id,
            gift_preferences=payload.gift_preferences,
            hobbies=payload.hobbies,
            interests=payload.interests,
            notes=payload.notes,
            updated_at=self._now(),
            expected_version=payload.expected_version,
        )
        return {"wishlist": _serialize_wishlist(updated)}

    def get_wishlist_dashboard(self, event_id: str, user_id: str) -> dict[str, Any]:
        event = self._require_event_and_active_participant(event_id, user_id)
        draw_status = str(event.get("status", "OPEN"))

        my_item = self._repo.get_wishlist(event_id, user_id)
        my_wishlist = _serialize_wishlist(my_item) if my_item is not None else None

        recipient_view: Optional[dict[str, Any]] = None
        if draw_status in ("MATCHED", "COMPLETED"):
            assignment = self._repo.get_assignment_for_giver(event_id, user_id)
            if assignment is not None and assignment.get("status") == "ACTIVE":
                recipient_id = assignment.get("recipientId")
                if isinstance(recipient_id, str) and recipient_id and recipient_id != user_id:
                    recipient_participant = self._repo.get_participant(event_id, recipient_id)
                    if (
                        recipient_participant is not None
                        and recipient_participant.get("status") == "ACTIVE"
                    ):
                        recipient_wishlist_item = self._repo.get_wishlist(event_id, recipient_id)
                        recipient_view = {
                            "displayName": str(recipient_participant.get("displayName", "Secret Santa Match")),
                            "wishlist": (
                                _serialize_wishlist(recipient_wishlist_item)
                                if recipient_wishlist_item is not None
                                else None
                            ),
                        }

        return {
            "eventId": event_id,
            "drawStatus": draw_status,
            "myWishlist": my_wishlist,
            "recipient": recipient_view,
        }
