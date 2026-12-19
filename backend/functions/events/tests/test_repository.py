"""Unit tests verifying DynamoDBEventRepository key design and transactions."""

from decimal import Decimal
from typing import Any, Dict, List

import pytest

from events.exceptions import ConflictError, ForbiddenError
from events.models import EventRecord, EventStatus, Participant, ParticipantRole
from events.repository import ClientError, DynamoDBEventRepository


class _FakeMeta:
    def __init__(self, client: Any) -> None:
        self.client = client


class _FakeClient:
    def __init__(self) -> None:
        self.transactions: List[List[Dict[str, Any]]] = []
        self.raise_on_transact: Exception | None = None

    def transact_write_items(self, *, TransactItems: List[Dict[str, Any]]) -> None:
        if self.raise_on_transact is not None:
            raise self.raise_on_transact
        self.transactions.append(TransactItems)


class _FakeTable:
    def __init__(self) -> None:
        self.query_items: List[Dict[str, Any]] = []
        self.get_item_result: Dict[str, Any] = {}
        self.update_return: Dict[str, Any] = {}
        self.raise_on_update: Exception | None = None

    def query(self, **kwargs: Any) -> Dict[str, Any]:
        del kwargs
        return {"Items": self.query_items}

    def get_item(self, **kwargs: Any) -> Dict[str, Any]:
        del kwargs
        return self.get_item_result

    def update_item(self, **kwargs: Any) -> Dict[str, Any]:
        del kwargs
        if self.raise_on_update is not None:
            raise self.raise_on_update
        return {"Attributes": self.update_return}


class _FakeDynamoResource:
    def __init__(self) -> None:
        self._client = _FakeClient()
        self.meta = _FakeMeta(self._client)
        self.table = _FakeTable()

    def Table(self, name: str) -> _FakeTable:
        del name
        return self.table


def test_dynamodb_repository_create_and_join_transactions():
    fake_ddb = _FakeDynamoResource()
    repo = DynamoDBEventRepository(table_name="TestEventsTable", dynamodb_resource=fake_ddb)

    event = EventRecord(
        event_id="evt_123",
        name="North Pole Exchange",
        description="Fun swap",
        budget=Decimal("30.00"),
        exchange_date="2026-12-24",
        max_participants=8,
        participant_count=1,
        status=EventStatus.OPEN,
        organizer_id="org-1",
        invite_code="SANTA-1234-ABCD",
        created_at="2026-12-01T00:00:00Z",
        updated_at="2026-12-01T00:00:00Z",
    )
    organizer = Participant(
        event_id="evt_123",
        user_id="org-1",
        display_name="Santa",
        email="santa@example.com",
        role=ParticipantRole.ORGANIZER,
        joined_at="2026-12-01T00:00:00Z",
    )

    repo.create_event(event, organizer)
    assert len(fake_ddb._client.transactions) == 1
    tx_items = fake_ddb._client.transactions[0]
    assert len(tx_items) == 4
    assert tx_items[0]["Put"]["Item"]["PK"] == "EVENT#evt_123"
    assert tx_items[0]["Put"]["Item"]["SK"] == "METADATA"
    assert tx_items[1]["Put"]["Item"]["SK"] == "PARTICIPANT#org-1"
    assert tx_items[2]["Put"]["Item"]["PK"] == "USER#org-1"
    assert tx_items[3]["Put"]["Item"]["PK"] == "INVITE#SANTA-1234-ABCD"


def test_dynamodb_repository_maps_transaction_conflict_to_already_joined():
    fake_ddb = _FakeDynamoResource()
    fake_ddb._client.raise_on_transact = ClientError(
        {
            "Error": {"Code": "TransactionCanceledException"},
            "CancellationReasons": [{"Code": "ConditionalCheckFailed"}],
        },
        "TransactWriteItems",
    )
    repo = DynamoDBEventRepository(table_name="TestEventsTable", dynamodb_resource=fake_ddb)

    participant = Participant(
        event_id="evt_123",
        user_id="user-2",
        display_name="Elf",
        email="elf@example.com",
        role=ParticipantRole.PARTICIPANT,
        joined_at="2026-12-02T00:00:00Z",
    )
    with pytest.raises(ConflictError) as exc:
        repo.join_event(
            event_id="evt_123",
            participant=participant,
            invite_code="SANTA-1234-ABCD",
            updated_at="2026-12-02T00:00:00Z",
        )
    assert exc.value.code == "ALREADY_JOINED"


def test_dynamodb_repository_update_enforces_organizer_condition():
    fake_ddb = _FakeDynamoResource()
    fake_ddb.table.raise_on_update = ClientError(
        {"Error": {"Code": "ConditionalCheckFailedException"}},
        "UpdateItem",
    )
    repo = DynamoDBEventRepository(table_name="TestEventsTable", dynamodb_resource=fake_ddb)

    with pytest.raises(ForbiddenError):
        repo.update_event(
            "evt_123",
            organizer_id="not-organizer",
            updates={"name": "Hijacked"},
            updated_at="2026-12-02T00:00:00Z",
        )
