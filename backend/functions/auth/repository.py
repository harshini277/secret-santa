"""DynamoDB repository for the Users table."""

from typing import Any, Dict, Optional, Protocol

from .config import get_settings
from .exceptions import ConflictError, NotFoundError
from .models import UserProfile

_SENSITIVE_KEY_NAMES = frozenset(
    {"password", "passwordHash", "token", "idToken", "accessToken", "refreshToken"}
)


class UserRepositoryProtocol(Protocol):
    """Storage interface implemented by DynamoDBUserRepository and test doubles."""

    def get_user(self, user_id: str) -> Optional[UserProfile]:
        """Fetch a user profile by verified Cognito user_id (sub)."""

    def create_user(self, profile: UserProfile) -> UserProfile:
        """Create a new user profile record without overwriting existing records."""

    def update_user(
        self,
        user_id: str,
        *,
        name: Optional[str] = None,
        city: Optional[str] = None,
        email: Optional[str] = None,
        updated_at: str,
    ) -> UserProfile:
        """Update permitted attributes on an existing user profile."""


def _item_to_profile(item: Dict[str, Any]) -> UserProfile:
    return UserProfile(
        user_id=str(item["userId"]),
        email=str(item.get("email", "")),
        name=str(item.get("name", "")),
        city=str(item.get("city", "")),
        created_at=str(item.get("createdAt", "")),
        updated_at=str(item.get("updatedAt", "")),
    )


def _assert_no_sensitive_keys(item: Dict[str, Any]) -> None:
    leaked = _SENSITIVE_KEY_NAMES.intersection(item.keys())
    if leaked:
        raise ValueError(f"Refusing to persist sensitive attributes: {sorted(leaked)}")


class DynamoDBUserRepository:
    """Amazon DynamoDB implementation targeting the dedicated Users table.

    Primary key schema:
    - Partition key: `userId` (String, verified Cognito `sub`)
    """

    def __init__(self, table: Any = None, table_name: Optional[str] = None) -> None:
        if table is not None:
            self._table = table
        else:
            import boto3  # Local import keeps unit tests lightweight

            resolved_name = table_name or get_settings().users_table_name
            self._table = boto3.resource("dynamodb").Table(resolved_name)

    def get_user(self, user_id: str) -> Optional[UserProfile]:
        response = self._table.get_item(Key={"userId": user_id}, ConsistentRead=True)
        item = response.get("Item")
        if not item:
            return None
        return _item_to_profile(item)

    def create_user(self, profile: UserProfile) -> UserProfile:
        from botocore.exceptions import ClientError

        item: Dict[str, Any] = {
            "userId": profile.user_id,
            "email": profile.email,
            "name": profile.name,
            "city": profile.city,
            "createdAt": profile.created_at,
            "updatedAt": profile.updated_at,
        }
        _assert_no_sensitive_keys(item)

        try:
            self._table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(userId)",
            )
        except ClientError as exc:
            error_code = exc.response.get("Error", {}).get("Code")
            if error_code == "ConditionalCheckFailedException":
                raise ConflictError("User profile already exists.") from exc
            raise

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
        from botocore.exceptions import ClientError

        expr_parts = ["#updatedAt = :updatedAt"]
        expr_names: Dict[str, str] = {"#updatedAt": "updatedAt"}
        expr_values: Dict[str, Any] = {":updatedAt": updated_at}

        if name is not None:
            expr_parts.append("#name = :name")
            expr_names["#name"] = "name"
            expr_values[":name"] = name

        if city is not None:
            expr_parts.append("#city = :city")
            expr_names["#city"] = "city"
            expr_values[":city"] = city

        if email is not None and email != "":
            expr_parts.append("#email = :email")
            expr_names["#email"] = "email"
            expr_values[":email"] = email

        try:
            response = self._table.update_item(
                Key={"userId": user_id},
                UpdateExpression="SET " + ", ".join(expr_parts),
                ConditionExpression="attribute_exists(userId)",
                ExpressionAttributeNames=expr_names,
                ExpressionAttributeValues=expr_values,
                ReturnValues="ALL_NEW",
            )
        except ClientError as exc:
            error_code = exc.response.get("Error", {}).get("Code")
            if error_code == "ConditionalCheckFailedException":
                raise NotFoundError("User profile not found.") from exc
            raise

        attributes = response.get("Attributes")
        if not attributes:
            raise NotFoundError("User profile not found.")
        return _item_to_profile(attributes)
