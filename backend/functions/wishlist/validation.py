"""Input validation matching contracts/api-contracts.md."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Optional

try:
    from .errors import ValidationError
except ImportError:  # pragma: no cover
    from errors import ValidationError

MAX_LIST_ITEMS = 20
MAX_GIFT_PREF_LEN = 120
MAX_TAG_LEN = 60
MAX_NOTES_LEN = 1000
EVENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,80}$")

# Fields that must never be accepted for authorization decisions.
ALLOWED_WISHLIST_FIELDS = frozenset(
    {"giftPreferences", "hobbies", "interests", "notes", "expectedVersion"}
)


@dataclass(frozen=True)
class ValidatedWishlistPayload:
    gift_preferences: list[str]
    hobbies: list[str]
    interests: list[str]
    notes: str
    expected_version: Optional[int] = None


def validate_event_id(event_id: Optional[str]) -> str:
    if not isinstance(event_id, str) or not EVENT_ID_PATTERN.match(event_id.strip()):
        raise ValidationError(
            "Invalid eventId path parameter.",
            details=[{"field": "eventId", "message": "Must be 1-80 alphanumeric, '-' or '_' characters."}],
        )
    return event_id.strip()


def parse_json_body(raw_body: Any) -> dict[str, Any]:
    if raw_body is None or raw_body == "":
        raise ValidationError("Request body is required.")
    if isinstance(raw_body, dict):
        return raw_body
    if not isinstance(raw_body, str):
        raise ValidationError("Request body must be a JSON object.")
    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise ValidationError("Request body contains invalid JSON.") from exc
    if not isinstance(parsed, dict):
        raise ValidationError("Request body must be a JSON object.")
    return parsed


def _validate_string_list(
    value: Any,
    field_name: str,
    max_item_len: int,
    errors: list[dict[str, str]],
) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list):
        errors.append({"field": field_name, "message": "Must be an array of strings."})
        return []
    if len(value) > MAX_LIST_ITEMS:
        errors.append(
            {"field": field_name, "message": f"Must contain at most {MAX_LIST_ITEMS} items."}
        )
        return []

    cleaned: list[str] = []
    for idx, item in enumerate(value):
        if not isinstance(item, str):
            errors.append({"field": f"{field_name}[{idx}]", "message": "Must be a string."})
            continue
        trimmed = item.strip()
        if not trimmed:
            errors.append(
                {"field": f"{field_name}[{idx}]", "message": "Must not be empty."}
            )
            continue
        if len(trimmed) > max_item_len:
            errors.append(
                {
                    "field": f"{field_name}[{idx}]",
                    "message": f"Must be {max_item_len} characters or fewer.",
                }
            )
            continue
        if any(ord(ch) < 32 and ch not in ("\t",) for ch in trimmed):
            errors.append(
                {
                    "field": f"{field_name}[{idx}]",
                    "message": "Must not contain control characters.",
                }
            )
            continue
        cleaned.append(trimmed)
    return cleaned


def validate_wishlist_payload(
    body: dict[str, Any],
    *,
    allow_expected_version: bool,
) -> ValidatedWishlistPayload:
    errors: list[dict[str, str]] = []

    unknown_fields = sorted(set(body.keys()) - ALLOWED_WISHLIST_FIELDS)
    if unknown_fields:
        errors.append(
            {
                "field": "body",
                "message": f"Unexpected fields are not allowed: {', '.join(unknown_fields)}.",
            }
        )

    gift_preferences = _validate_string_list(
        body.get("giftPreferences"), "giftPreferences", MAX_GIFT_PREF_LEN, errors
    )
    hobbies = _validate_string_list(body.get("hobbies"), "hobbies", MAX_TAG_LEN, errors)
    interests = _validate_string_list(
        body.get("interests"), "interests", MAX_TAG_LEN, errors
    )

    raw_notes = body.get("notes", "")
    notes = ""
    if raw_notes is None:
        notes = ""
    elif not isinstance(raw_notes, str):
        errors.append({"field": "notes", "message": "Must be a string."})
    else:
        notes = raw_notes.strip()
        if len(notes) > MAX_NOTES_LEN:
            errors.append(
                {"field": "notes", "message": f"Must be {MAX_NOTES_LEN} characters or fewer."}
            )

    expected_version: Optional[int] = None
    if "expectedVersion" in body and body["expectedVersion"] is not None:
        if not allow_expected_version:
            errors.append(
                {"field": "expectedVersion", "message": "Only supported on PUT requests."}
            )
        else:
            raw_ver = body["expectedVersion"]
            if isinstance(raw_ver, bool) or not isinstance(raw_ver, int) or raw_ver < 1:
                errors.append(
                    {"field": "expectedVersion", "message": "Must be a positive integer."}
                )
            else:
                expected_version = raw_ver

    if errors:
        raise ValidationError("Wishlist validation failed.", details=errors)

    return ValidatedWishlistPayload(
        gift_preferences=gift_preferences,
        hobbies=hobbies,
        interests=interests,
        notes=notes,
        expected_version=expected_version,
    )
