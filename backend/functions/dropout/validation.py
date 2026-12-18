"""Input validation for POST /events/{eventId}/withdraw."""

from __future__ import annotations

import json
import re
from typing import Any, Optional

try:
    from .errors import ValidationError
except ImportError:  # pragma: no cover
    from errors import ValidationError

EVENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
MAX_REASON_LEN = 300
ALLOWED_WITHDRAW_FIELDS = frozenset({"reason"})


def validate_event_id(event_id: Optional[str]) -> str:
    if not isinstance(event_id, str) or not EVENT_ID_PATTERN.match(event_id.strip()):
        raise ValidationError(
            "Invalid eventId path parameter.",
            details=[{"field": "eventId", "message": "Must be 1-80 alphanumeric, '-' or '_' characters."}],
        )
    return event_id.strip()


def parse_withdraw_reason(raw_body: Any) -> Optional[str]:
    if raw_body is None or raw_body == "":
        return None
    if isinstance(raw_body, dict):
        parsed = raw_body
    elif isinstance(raw_body, str):
        try:
            parsed = json.loads(raw_body)
        except json.JSONDecodeError as exc:
            raise ValidationError("Request body contains invalid JSON.") from exc
        if not isinstance(parsed, dict):
            raise ValidationError("Request body must be a JSON object.")
    else:
        raise ValidationError("Request body must be a JSON object.")

    unknown_fields = sorted(set(parsed.keys()) - ALLOWED_WITHDRAW_FIELDS)
    if unknown_fields:
        raise ValidationError(
            "Invalid withdraw payload.",
            details=[
                {
                    "field": "body",
                    "message": f"Unexpected fields are not allowed: {', '.join(unknown_fields)}.",
                }
            ],
        )

    raw_reason = parsed.get("reason")
    if raw_reason is None:
        return None
    if not isinstance(raw_reason, str):
        raise ValidationError(
            "Invalid withdraw reason.",
            details=[{"field": "reason", "message": "Must be a string."}],
        )
    trimmed = raw_reason.strip()
    if len(trimmed) > MAX_REASON_LEN:
        raise ValidationError(
            "Invalid withdraw reason.",
            details=[{"field": "reason", "message": f"Must be {MAX_REASON_LEN} characters or fewer."}],
        )
    return trimmed or None
