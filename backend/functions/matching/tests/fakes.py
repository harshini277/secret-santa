"""In-memory DynamoDB test doubles supporting conditional writes and transactions."""

from __future__ import annotations

import threading
from typing import Any, Dict, List, Mapping, Optional

from backend.functions.matching.repository import ClientError


def _conditional_error(code: str = "ConditionalCheckFailedException") -> ClientError:
    return ClientError({"Error": {"Code": code, "Message": code}}, "DynamoDBFake")


class FakeTable:
    """Thread-safe in-memory DynamoDB table double for Participants, Events, and Assignments."""

    def __init__(self, key_names: tuple[str, ...]) -> None:
        self.key_names = key_names
        self.items: Dict[tuple[str, ...], Dict[str, Any]] = {}
        self.lock = threading.RLock()
        self.scan_count = 0
        self.query_count = 0
        self.fail_put_after: Optional[int] = None
        self.fail_delete_once = False
        self._put_calls = 0

    def _key_tuple(self, key: Mapping[str, Any]) -> tuple[str, ...]:
        return tuple(str(key[k]) for k in self.key_names)

    def seed(self, item: Mapping[str, Any]) -> None:
        with self.lock:
            self.items[self._key_tuple(item)] = dict(item)

    def get_item(self, Key: Mapping[str, Any]) -> Dict[str, Any]:
        with self.lock:
            item = self.items.get(self._key_tuple(Key))
            return {"Item": dict(item)} if item is not None else {}

    def query(self, **kwargs: Any) -> Dict[str, Any]:
        with self.lock:
            self.query_count += 1
            expr = kwargs.get("KeyConditionExpression")
            event_id: Optional[str] = None
            if isinstance(expr, dict):
                event_id = next(iter(expr.values()), None)
            elif expr is not None and hasattr(expr, "_values"):
                event_id = expr._values[1]  # type: ignore[index]

            matched = [
                dict(item)
                for item in self.items.values()
                if event_id is None or item.get(self.key_names[0]) == event_id
            ]
            return {"Items": matched}

    def scan(self, **kwargs: Any) -> Dict[str, Any]:
        with self.lock:
            self.scan_count += 1
            return {"Items": [dict(v) for v in self.items.values()]}

    def put_item(self, Item: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        condition = kwargs.get("ConditionExpression", "")
        values = kwargs.get("ExpressionAttributeValues", {})
        with self.lock:
            self._put_calls += 1
            if self.fail_put_after is not None and self._put_calls > self.fail_put_after:
                raise RuntimeError("Simulated DynamoDB write failure")

            kt = self._key_tuple(Item)
            existing = self.items.get(kt)
            if "attribute_not_exists" in condition and existing is not None:
                allow_stale = (
                    "started_at < :stale_before" in condition
                    and existing.get("status") == values.get(":in_progress")
                    and str(existing.get("started_at", "")) < str(values.get(":stale_before", ""))
                )
                if not allow_stale:
                    raise _conditional_error("ConditionalCheckFailedException")
            self.items[kt] = dict(Item)
            return {}

    def update_item(self, Key: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        condition = kwargs.get("ConditionExpression", "")
        values = kwargs.get("ExpressionAttributeValues", {})
        with self.lock:
            kt = self._key_tuple(Key)
            existing = self.items.get(kt)
            if "#st = :in_progress" in condition:
                if not existing or existing.get("status") != values.get(":in_progress"):
                    raise _conditional_error("ConditionalCheckFailedException")
            if existing is None:
                existing = dict(Key)
            existing["status"] = values.get(":drawn", existing.get("status"))
            if ":dt" in values:
                existing["drawn_at"] = values[":dt"]
            if ":by" in values:
                existing["drawn_by"] = values[":by"]
            if ":cnt" in values:
                existing["participant_count"] = values[":cnt"]
            if ":itype" in values:
                existing["item_type"] = values[":itype"]
            self.items[kt] = existing
            return {}

    def delete_item(self, Key: Mapping[str, Any], **kwargs: Any) -> Dict[str, Any]:
        condition = kwargs.get("ConditionExpression", "")
        values = kwargs.get("ExpressionAttributeValues", {})
        with self.lock:
            if self.fail_delete_once:
                self.fail_delete_once = False
                raise RuntimeError("Simulated rollback delete failure")

            kt = self._key_tuple(Key)
            existing = self.items.get(kt)
            if "#st = :in_progress" in condition:
                if not existing or existing.get("status") != values.get(":in_progress"):
                    raise _conditional_error("ConditionalCheckFailedException")
            if "created_at = :dt" in condition:
                if not existing or existing.get("created_at") != values.get(":dt"):
                    raise _conditional_error("ConditionalCheckFailedException")
            self.items.pop(kt, None)
            return {}


class FakeDynamoDBClient:
    """Thread-safe in-memory DynamoDB client implementing atomic transact_write_items."""

    def __init__(self, tables: Mapping[str, FakeTable]) -> None:
        self.tables = dict(tables)
        self.lock = threading.RLock()
        self.fail_next_transaction = False

    @staticmethod
    def _decode_attr(av: Mapping[str, Any]) -> Any:
        if "S" in av:
            return av["S"]
        if "N" in av:
            raw = av["N"]
            return int(raw) if raw.isdigit() else float(raw)
        if "BOOL" in av:
            return av["BOOL"]
        return av

    def _decode_map(self, raw_map: Mapping[str, Mapping[str, Any]]) -> Dict[str, Any]:
        return {k: self._decode_attr(v) for k, v in raw_map.items()}

    def transact_write_items(self, TransactItems: List[Mapping[str, Any]]) -> Dict[str, Any]:
        with self.lock:
            if self.fail_next_transaction:
                self.fail_next_transaction = False
                raise _conditional_error("TransactionCanceledException")

            # Phase 1: Validate all conditions before mutating any table
            for entry in TransactItems:
                if "Put" in entry:
                    put = entry["Put"]
                    table = self.tables[put["TableName"]]
                    item = self._decode_map(put["Item"])
                    kt = table._key_tuple(item)
                    if "attribute_not_exists" in put.get("ConditionExpression", "") and kt in table.items:
                        raise _conditional_error("TransactionCanceledException")
                elif "Update" in entry:
                    upd = entry["Update"]
                    table = self.tables[upd["TableName"]]
                    key = self._decode_map(upd["Key"])
                    vals = self._decode_map(upd.get("ExpressionAttributeValues", {}))
                    kt = table._key_tuple(key)
                    existing = table.items.get(kt)
                    if "#st = :in_progress" in upd.get("ConditionExpression", ""):
                        if not existing or existing.get("status") != vals.get(":in_progress"):
                            raise _conditional_error("TransactionCanceledException")

            # Phase 2: Commit atomically
            for entry in TransactItems:
                if "Put" in entry:
                    put = entry["Put"]
                    table = self.tables[put["TableName"]]
                    item = self._decode_map(put["Item"])
                    table.items[table._key_tuple(item)] = item
                elif "Update" in entry:
                    upd = entry["Update"]
                    table = self.tables[upd["TableName"]]
                    key = self._decode_map(upd["Key"])
                    vals = self._decode_map(upd.get("ExpressionAttributeValues", {}))
                    kt = table._key_tuple(key)
                    existing = table.items.get(kt, dict(key))
                    existing["status"] = vals[":drawn"]
                    existing["drawn_at"] = vals[":dt"]
                    existing["drawn_by"] = vals[":by"]
                    existing["participant_count"] = vals[":cnt"]
                    if ":itype" in vals:
                        existing["item_type"] = vals[":itype"]
                    table.items[kt] = existing

            return {}
