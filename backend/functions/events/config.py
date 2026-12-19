"""Configuration settings loaded from environment variables."""

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the Event Management Lambda functions."""

    table_name: str
    allowed_origin: str
    min_participants_for_draw: int = 3
    max_participants_limit: int = 500
    max_budget_limit: int = 100_000


def get_settings() -> Settings:
    """Load settings from environment variables without hardcoding credentials."""
    table_name = (
        os.environ.get("EVENTS_TABLE_NAME")
        or os.environ.get("TABLE_NAME")
        or "SecretSantaSortedTable"
    )
    allowed_origin = os.environ.get("CORS_ALLOWED_ORIGIN", "*")
    return Settings(
        table_name=table_name,
        allowed_origin=allowed_origin,
    )
