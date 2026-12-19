"""Configuration settings loaded from environment variables."""

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the Auth & User Profile Lambda functions."""

    users_table_name: str
    allowed_origin: str
    max_body_bytes: int = 8_192
    min_name_length: int = 2
    max_name_length: int = 80
    max_city_length: int = 80


def get_settings() -> Settings:
    """Load runtime configuration without hardcoding credentials or secrets."""
    table_name = (
        os.environ.get("USERS_TABLE_NAME")
        or os.environ.get("TABLE_NAME")
        or "SecretSantaUsersTable"
    )
    allowed_origin = os.environ.get("CORS_ALLOWED_ORIGIN", "*")
    return Settings(
        users_table_name=table_name,
        allowed_origin=allowed_origin,
    )
