"""Input parsing and strict validation for profile update requests."""

import base64
from dataclasses import dataclass
import json
import re
from typing import Any, Dict, Optional

from .config import Settings, get_settings
from .exceptions import ValidationError

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x1f\x7f]")

ALLOWED_UPDATE_FIELDS = frozenset({"name", "city"})
FORBIDDEN_SECURITY_FIELDS = frozenset(
    {
        "password",
        "passwordhash",
        "newpassword",
        "oldpassword",
        "token",
        "idtoken",
        "accesstoken",
        "refreshtoken",
        "userid",
        "user_id",
        "sub",
        "role",
        "isadmin",
        "groups",
    }
)


@dataclass(frozen=True)
class ProfileUpdateInput:
    """Validated fields permitted for a user profile update."""

    name: Optional[str] = None
    city: Optional[str] = None


def _decode_raw_body(event_body: Any, is_base64_encoded: bool, max_bytes: int) -> str:
    if event_body is None:
        raise ValidationError("Request body is required.")

    if isinstance(event_body, dict):
        encoded = json.dumps(event_body).encode("utf-8")
        if len(encoded) > max_bytes:
            raise ValidationError("Request body exceeds maximum allowed size.")
        return encoded.decode("utf-8")

    if not isinstance(event_body, str):
        raise ValidationError("Request body must be valid JSON.")

    if is_base64_encoded:
        try:
            decoded_bytes = base64.b64decode(event_body, validate=True)
        except ValueError as exc:
            raise ValidationError("Invalid base64-encoded request body.") from exc
        if len(decoded_bytes) > max_bytes:
            raise ValidationError("Request body exceeds maximum allowed size.")
        try:
            return decoded_bytes.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValidationError("Request body must be valid UTF-8 JSON.") from exc

    if len(event_body.encode("utf-8")) > max_bytes:
        raise ValidationError("Request body exceeds maximum allowed size.")
    return event_body


def parse_json_body(
    event_body: Any,
    *,
    is_base64_encoded: bool = False,
    settings: Optional[Settings] = None,
) -> Dict[str, Any]:
    """Safely decode and parse a JSON object request body."""
    cfg = settings or get_settings()
    raw_text = _decode_raw_body(event_body, is_base64_encoded, cfg.max_body_bytes)
    if not raw_text.strip():
        raise ValidationError("Request body cannot be empty.")

    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ValidationError("Request body must be valid JSON.") from exc

    if not isinstance(parsed, dict):
        raise ValidationError("Request body must be a JSON object.")
    return parsed


def _validate_text_field(
    value: Any,
    field_name: str,
    *,
    min_length: int,
    max_length: int,
    allow_empty: bool = False,
) -> str:
    if not isinstance(value, str):
        raise ValidationError(
            f"'{field_name}' must be a string.",
            details={field_name: f"'{field_name}' must be a string."},
        )

    cleaned = " ".join(value.strip().split())
    if _CONTROL_CHAR_RE.search(cleaned):
        raise ValidationError(
            f"'{field_name}' contains invalid control characters.",
            details={field_name: f"'{field_name}' contains invalid characters."},
        )

    if allow_empty and cleaned == "":
        return ""

    if len(cleaned) < min_length:
        raise ValidationError(
            f"'{field_name}' must be at least {min_length} characters long.",
            details={field_name: f"Must be at least {min_length} characters."},
        )

    if len(cleaned) > max_length:
        raise ValidationError(
            f"'{field_name}' must be at most {max_length} characters long.",
            details={field_name: f"Must be at most {max_length} characters."},
        )

    return cleaned


def validate_profile_update(
    payload: Dict[str, Any],
    *,
    settings: Optional[Settings] = None,
) -> ProfileUpdateInput:
    """Validate and normalize a PUT /profile payload.

    Rejects read-only, identity, credential, or unknown fields so users can
    only update their own permitted profile metadata (`name` and `city`).
    """
    cfg = settings or get_settings()

    if not payload:
        raise ValidationError(
            "Provide at least one field to update ('name' or 'city')."
        )

    field_errors: Dict[str, str] = {}
    for key in payload:
        lower_key = str(key).lower()
        if lower_key in FORBIDDEN_SECURITY_FIELDS:
            field_errors[key] = f"Field '{key}' cannot be modified through profile updates."
        elif key == "email":
            field_errors[key] = "Email is managed by Amazon Cognito and cannot be changed here."
        elif key not in ALLOWED_UPDATE_FIELDS:
            field_errors[key] = f"Unsupported profile field '{key}'."

    if field_errors:
        raise ValidationError(
            "Request contains disallowed or unsupported fields.",
            details=field_errors,
        )

    validated_name: Optional[str] = None
    validated_city: Optional[str] = None

    if "name" in payload:
        try:
            validated_name = _validate_text_field(
                payload["name"],
                "name",
                min_length=cfg.min_name_length,
                max_length=cfg.max_name_length,
                allow_empty=False,
            )
        except ValidationError as exc:
            field_errors.update(exc.details or {"name": exc.message})

    if "city" in payload:
        if payload["city"] is None:
            validated_city = ""
        else:
            try:
                validated_city = _validate_text_field(
                    payload["city"],
                    "city",
                    min_length=2,
                    max_length=cfg.max_city_length,
                    allow_empty=True,
                )
            except ValidationError as exc:
                field_errors.update(exc.details or {"city": exc.message})

    if field_errors:
        first_message = next(iter(field_errors.values()))
        raise ValidationError(first_message, details=field_errors)

    return ProfileUpdateInput(name=validated_name, city=validated_city)
