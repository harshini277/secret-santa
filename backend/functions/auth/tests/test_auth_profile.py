"""Unit tests for Auth & User Profile Lambda handlers, validation, and security."""

import base64
import json
import logging

from auth.handlers import get_profile_handler, lambda_handler, update_profile_handler
from auth.models import AuthenticatedUser
from auth.profile_service import ProfileService
from auth.repository import DynamoDBUserRepository

from .conftest import InMemoryUserRepository, make_http_event


class TestProfileRetrievalAndCreation:
    def test_get_profile_auto_creates_from_cognito_claims(
        self, profile_service: ProfileService, user_repo: InMemoryUserRepository
    ) -> None:
        event = make_http_event(
            "GET",
            sub="sub-user-001",
            email="elf@northpole.example",
            name="Buddy Elf",
            custom_city="North Pole",
        )
        response = get_profile_handler(event, service=profile_service)

        assert response["statusCode"] == 200
        body = json.loads(response["body"])
        assert body == {
            "userId": "sub-user-001",
            "email": "elf@northpole.example",
            "name": "Buddy Elf",
            "city": "North Pole",
            "createdAt": "2026-12-18T10:00:00Z",
            "updatedAt": "2026-12-18T10:00:00Z",
        }
        assert "password" not in user_repo.raw_writes["sub-user-001"]
        assert "sub-user-001" in user_repo.items

    def test_get_profile_returns_existing_profile_without_overwriting(
        self, profile_service: ProfileService
    ) -> None:
        first_get = make_http_event("GET", sub="sub-user-002", name="Initial Name")
        get_profile_handler(first_get, service=profile_service)

        update_event = make_http_event(
            "PUT",
            sub="sub-user-002",
            body=json.dumps({"name": "Updated Name", "city": "Boston"}),
        )
        update_profile_handler(update_event, service=profile_service)

        second_get = make_http_event("GET", sub="sub-user-002", name="Stale Claim Name")
        response = get_profile_handler(second_get, service=profile_service)

        assert response["statusCode"] == 200
        body = json.loads(response["body"])
        assert body["name"] == "Updated Name"
        assert body["city"] == "Boston"
        assert body["createdAt"] == "2026-12-18T10:00:00Z"
        assert body["updatedAt"] == "2026-12-18T10:05:00Z"


class TestProfileUpdates:
    def test_put_profile_updates_name_and_city(
        self, profile_service: ProfileService
    ) -> None:
        put_event = make_http_event(
            "PUT",
            sub="sub-user-003",
            email="maria@example.com",
            body=json.dumps({"name": "  Maria   Winter  ", "city": "  Seattle "}),
        )
        response = update_profile_handler(put_event, service=profile_service)

        assert response["statusCode"] == 200
        body = json.loads(response["body"])
        assert body["userId"] == "sub-user-003"
        assert body["name"] == "Maria Winter"
        assert body["city"] == "Seattle"
        assert body["email"] == "maria@example.com"

    def test_put_profile_supports_base64_encoded_body(
        self, profile_service: ProfileService
    ) -> None:
        raw = json.dumps({"name": "Noel Star", "city": "Denver"}).encode("utf-8")
        event = make_http_event(
            "PUT",
            sub="sub-user-004",
            body=base64.b64encode(raw).decode("utf-8"),
        )
        event["isBase64Encoded"] = True

        response = update_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 200
        assert json.loads(response["body"])["city"] == "Denver"

    def test_put_profile_allows_clearing_city(
        self, profile_service: ProfileService
    ) -> None:
        update_profile_handler(
            make_http_event("PUT", sub="sub-user-005", body=json.dumps({"name": "Alex Snow", "city": "Chicago"})),
            service=profile_service,
        )
        response = update_profile_handler(
            make_http_event("PUT", sub="sub-user-005", body=json.dumps({"city": ""})),
            service=profile_service,
        )
        assert response["statusCode"] == 200
        body = json.loads(response["body"])
        assert body["name"] == "Alex Snow"
        assert body["city"] == ""

    def test_put_profile_rejects_short_name(self, profile_service: ProfileService) -> None:
        event = make_http_event("PUT", body=json.dumps({"name": "A"}))
        response = update_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 400
        payload = json.loads(response["body"])
        assert payload["error"]["code"] == "VALIDATION_ERROR"
        assert "name" in payload["error"]["details"]

    def test_put_profile_rejects_empty_payload(self, profile_service: ProfileService) -> None:
        event = make_http_event("PUT", body=json.dumps({}))
        response = update_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 400
        assert json.loads(response["body"])["error"]["code"] == "VALIDATION_ERROR"

    def test_put_profile_rejects_invalid_json(self, profile_service: ProfileService) -> None:
        event = make_http_event("PUT", body="{not-json")
        response = update_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 400
        assert json.loads(response["body"])["error"]["code"] == "VALIDATION_ERROR"

    def test_put_profile_rejects_password_and_identity_fields(
        self, profile_service: ProfileService
    ) -> None:
        event = make_http_event(
            "PUT",
            sub="sub-user-006",
            body=json.dumps(
                {
                    "name": "Sneaky User",
                    "password": "plaintext-password",
                    "userId": "victim-user-999",
                    "email": "spoofed@evil.example",
                    "role": "ADMIN",
                }
            ),
        )
        response = update_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 400
        details = json.loads(response["body"])["error"]["details"]
        assert "password" in details
        assert "userId" in details
        assert "email" in details
        assert "role" in details


class TestSecurityAndAuthorization:
    def test_missing_authorizer_returns_401(self, profile_service: ProfileService) -> None:
        event = make_http_event("GET", include_authorizer=False)
        response = get_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 401
        assert json.loads(response["body"])["error"]["code"] == "UNAUTHORIZED"

    def test_missing_sub_claim_returns_401(self, profile_service: ProfileService) -> None:
        event = make_http_event("GET", sub=None)
        response = get_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 401
        assert json.loads(response["body"])["error"]["code"] == "UNAUTHORIZED"

    def test_invalid_token_use_claim_returns_401(self, profile_service: ProfileService) -> None:
        event = make_http_event("GET", token_use="refresh")
        response = get_profile_handler(event, service=profile_service)
        assert response["statusCode"] == 401

    def test_query_param_user_id_is_ignored_for_isolation(
        self, profile_service: ProfileService
    ) -> None:
        # Seed victim profile
        get_profile_handler(
            make_http_event("GET", sub="victim-sub", email="victim@example.com", name="Victim User"),
            service=profile_service,
        )
        # Attacker passes victim's userId in query string
        attacker_event = make_http_event(
            "GET",
            sub="attacker-sub",
            email="attacker@example.com",
            name="Attacker User",
            query_params={"userId": "victim-sub"},
        )
        response = get_profile_handler(attacker_event, service=profile_service)
        assert response["statusCode"] == 200
        body = json.loads(response["body"])
        assert body["userId"] == "attacker-sub"
        assert body["email"] == "attacker@example.com"

    def test_tokens_are_never_logged(
        self, profile_service: ProfileService, caplog
    ) -> None:
        secret_jwt = "Bearer super-secret-jwt-token-xyz-12345"
        event = make_http_event(
            "GET",
            include_authorizer=False,
            headers={"authorization": secret_jwt},
        )
        with caplog.at_level(logging.DEBUG):
            get_profile_handler(event, service=profile_service)

        combined_logs = " ".join(record.getMessage() for record in caplog.records)
        assert "super-secret-jwt-token-xyz-12345" not in combined_logs

    def test_unified_router_methods_and_options(self, profile_service: ProfileService) -> None:
        options_resp = lambda_handler(make_http_event("OPTIONS"), service=profile_service)
        assert options_resp["statusCode"] == 204

        delete_resp = lambda_handler(make_http_event("DELETE"), service=profile_service)
        assert delete_resp["statusCode"] == 405

        unknown_resp = lambda_handler(
            make_http_event("GET", path="/other"), service=profile_service
        )
        assert unknown_resp["statusCode"] == 404


class TestDynamoDBRepositorySafety:
    def test_create_user_with_mocked_table(self) -> None:
        class FakeTable:
            def __init__(self) -> None:
                self.saved = {}

            def get_item(self, Key, ConsistentRead=True):
                item = self.saved.get(Key["userId"])
                return {"Item": item} if item else {}

            def put_item(self, Item, ConditionExpression):
                assert ConditionExpression == "attribute_not_exists(userId)"
                self.saved[Item["userId"]] = dict(Item)

            def update_item(
                self,
                Key,
                UpdateExpression,
                ConditionExpression,
                ExpressionAttributeNames,
                ExpressionAttributeValues,
                ReturnValues,
            ):
                assert ConditionExpression == "attribute_exists(userId)"
                item = self.saved[Key["userId"]]
                for alias, value_key in [
                    ("#name", ":name"),
                    ("#city", ":city"),
                    ("#email", ":email"),
                    ("#updatedAt", ":updatedAt"),
                ]:
                    if alias in ExpressionAttributeNames and value_key in ExpressionAttributeValues:
                        item[ExpressionAttributeNames[alias]] = ExpressionAttributeValues[value_key]
                return {"Attributes": dict(item)}

        table = FakeTable()
        repo = DynamoDBUserRepository(table=table)
        service = ProfileService(repo, clock=lambda: "2026-12-18T09:00:00Z")

        user = AuthenticatedUser(
            user_id="ddb-user-1",
            email="ddb@example.com",
            name="DDB User",
            city="Portland",
        )
        created = service.get_profile(user)
        assert created.user_id == "ddb-user-1"
        assert "password" not in table.saved["ddb-user-1"]

        updated = service.update_profile(
            user,
            json.dumps({"name": "Updated DDB User", "city": "Austin"}),
        )
        assert updated.name == "Updated DDB User"
        assert updated.city == "Austin"
