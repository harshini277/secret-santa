"""Domain models for authenticated identity and user profiles."""

from dataclasses import dataclass
from typing import Any, Dict


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified identity extracted solely from Cognito JWT authorizer claims."""

    user_id: str
    email: str = ""
    name: str = ""
    city: str = ""


@dataclass(frozen=True)
class UserProfile:
    """User profile persisted in the Users DynamoDB table.

    Passwords, tokens, and Cognito credentials are never stored here.
    """

    user_id: str
    email: str
    name: str
    city: str
    created_at: str
    updated_at: str

    def to_dict(self) -> Dict[str, Any]:
        """Serialize to the public camelCase API contract."""
        return {
            "userId": self.user_id,
            "email": self.email,
            "name": self.name,
            "city": self.city,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
        }
