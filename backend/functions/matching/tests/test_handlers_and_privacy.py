"""Tests for Lambda API handlers, Cognito JWT authorization, withdrawal handling, and privacy."""

from __future__ import annotations

import json
import unittest

from backend.functions.matching.handlers import (
    generate_handler,
    get_my_assignment_handler,
    lambda_handler,
)
from backend.functions.matching.repository import DRAW_META_GIVER_ID, MatchingRepository
from backend.functions.matching.tests.fakes import FakeDynamoDBClient, FakeTable


def _jwt_event(
    *,
    event_id: str = "evt-holiday",
    sub: str | None = "user-0",
    method: str = "GET",
    path: str = "/events/evt-holiday/my-assignment",
    query: dict | None = None,
    body: dict | None = None,
) -> dict:
    event: dict = {
        "pathParameters": {"eventId": event_id} if event_id else {},
        "rawPath": path,
        "requestContext": {
            "http": {"method": method},
            "authorizer": {"jwt": {"claims": {"sub": sub}}} if sub is not None else {},
        },
    }
    if query is not None:
        event["queryStringParameters"] = query
    if body is not None:
        event["body"] = json.dumps(body)
    return event


class HandlerAndPrivacyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.participants_table = FakeTable(("event_id", "user_id"))
        self.assignments_table = FakeTable(("event_id", "giver_id"))
        self.events_table = FakeTable(("event_id",))
        self.events_table.seed(
            {
                "event_id": "evt-holiday",
                "organizer_id": "user-0",
                "status": "OPEN",
            }
        )
        for i in range(4):
            self.participants_table.seed(
                {
                    "event_id": "evt-holiday",
                    "user_id": f"user-{i}",
                    "display_name": f"Holiday Guest {i}",
                    "is_organizer": (i == 0),
                    "status": "ACTIVE",
                }
            )
        self.client = FakeDynamoDBClient({"Assignments": self.assignments_table})
        self.repo = MatchingRepository(
            participants_table=self.participants_table,
            assignments_table=self.assignments_table,
            events_table=self.events_table,
            dynamodb_client=self.client,
            participants_table_name="Participants",
            assignments_table_name="Assignments",
            events_table_name="Events",
        )

    def test_unauthenticated_and_reserved_sub_rejected_with_401(self) -> None:
        resp_gen = generate_handler(
            _jwt_event(sub=None, method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )
        self.assertEqual(resp_gen["statusCode"], 401)

        resp_get = get_my_assignment_handler(_jwt_event(sub=None), repository=self.repo)
        self.assertEqual(resp_get["statusCode"], 401)

        resp_sentinel = get_my_assignment_handler(
            _jwt_event(sub=DRAW_META_GIVER_ID), repository=self.repo
        )
        self.assertEqual(resp_sentinel["statusCode"], 401)

    def test_non_organizer_cannot_generate_draw(self) -> None:
        resp = generate_handler(
            _jwt_event(sub="user-1", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )
        self.assertEqual(resp["statusCode"], 403)
        self.assertEqual(json.loads(resp["body"])["error"], "FORBIDDEN_ORGANIZER_ONLY")

    def test_participant_flag_cannot_override_authoritative_event_organizer(self) -> None:
        # Even if user-1's participant record claims is_organizer=True, Events.organizer_id is user-0.
        self.participants_table.seed(
            {
                "event_id": "evt-holiday",
                "user_id": "user-1",
                "display_name": "Spoofed Co-Org",
                "is_organizer": True,
                "role": "ORGANIZER",
                "status": "ACTIVE",
            }
        )
        resp = generate_handler(
            _jwt_event(sub="user-1", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )
        self.assertEqual(resp["statusCode"], 403)
        self.assertEqual(json.loads(resp["body"])["error"], "FORBIDDEN_ORGANIZER_ONLY")

    def test_generate_never_exposes_assignments_even_to_organizer(self) -> None:
        resp = generate_handler(
            _jwt_event(sub="user-0", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )
        self.assertEqual(resp["statusCode"], 201)
        payload = json.loads(resp["body"])
        self.assertEqual(set(payload.keys()), {"eventId", "status", "participantCount", "drawnAt"})
        self.assertEqual(payload["status"], "DRAWN")
        self.assertEqual(payload["participantCount"], 4)

    def test_my_assignment_before_draw_returns_not_drawn_message_state(self) -> None:
        resp = get_my_assignment_handler(_jwt_event(sub="user-2"), repository=self.repo)
        self.assertEqual(resp["statusCode"], 200)
        payload = json.loads(resp["body"])
        self.assertEqual(payload["status"], "NOT_DRAWN")
        self.assertTrue(payload["isReady"])
        self.assertEqual(payload["participantCount"], 4)
        self.assertFalse(payload["isOrganizer"])
        self.assertIsNone(payload["assignment"])

    def test_my_assignment_returns_only_authenticated_users_recipient(self) -> None:
        generate_handler(
            _jwt_event(sub="user-0", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )

        seen_recipients = set()
        for i in range(4):
            uid = f"user-{i}"
            resp = get_my_assignment_handler(_jwt_event(sub=uid), repository=self.repo)
            self.assertEqual(resp["statusCode"], 200)
            payload = json.loads(resp["body"])
            assignment = payload["assignment"]
            self.assertIsNotNone(assignment)
            self.assertNotEqual(assignment["recipientId"], uid)
            self.assertNotIn("assignments", payload)
            seen_recipients.add(assignment["recipientId"])

        self.assertEqual(seen_recipients, {"user-0", "user-1", "user-2", "user-3"})

        self.assertEqual(self.assignments_table.scan_count, 0)
        self.assertEqual(self.assignments_table.query_count, 0)

    def test_withdrawn_participant_cannot_retrieve_stale_assignment(self) -> None:
        generate_handler(
            _jwt_event(sub="user-0", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )

        # Confirm user-2 has an assignment before withdrawing
        before = get_my_assignment_handler(_jwt_event(sub="user-2"), repository=self.repo)
        self.assertEqual(before["statusCode"], 200)
        self.assertIsNotNone(json.loads(before["body"])["assignment"])

        # user-2 withdraws/drops out after the draw
        self.participants_table.seed(
            {
                "event_id": "evt-holiday",
                "user_id": "user-2",
                "display_name": "Holiday Guest 2",
                "status": "WITHDRAWN",
            }
        )

        # user-2 must no longer retrieve their stale assignment
        after_withdrawn = get_my_assignment_handler(_jwt_event(sub="user-2"), repository=self.repo)
        self.assertEqual(after_withdrawn["statusCode"], 403)
        self.assertEqual(json.loads(after_withdrawn["body"])["error"], "NOT_EVENT_PARTICIPANT")

        # Whoever was assigned TO user-2 must not see user-2 as an active recipient
        for active_uid in ("user-0", "user-1", "user-3"):
            rec = self.repo.get_my_assignment("evt-holiday", active_uid)
            resp = get_my_assignment_handler(_jwt_event(sub=active_uid), repository=self.repo)
            payload = json.loads(resp["body"])
            if rec and rec.recipient_id == "user-2":
                self.assertIsNone(payload["assignment"])
                self.assertIn("withdrawn", payload["readinessReason"].lower())
            else:
                self.assertIsNotNone(payload["assignment"])

    def test_spoofed_giver_id_is_never_trusted(self) -> None:
        generate_handler(
            _jwt_event(sub="user-0", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )

        spoofed_event = _jwt_event(
            sub="user-1",
            query={"giver_id": "user-2", "userId": "user-2"},
            body={"giver_id": "user-2"},
        )
        resp = get_my_assignment_handler(spoofed_event, repository=self.repo)
        self.assertEqual(resp["statusCode"], 200)

        actual_user_1 = self.repo.get_my_assignment("evt-holiday", "user-1")
        assert actual_user_1 is not None
        payload = json.loads(resp["body"])
        self.assertEqual(payload["assignment"]["recipientId"], actual_user_1.recipient_id)

    def test_outsider_cannot_access_event_assignment(self) -> None:
        resp = get_my_assignment_handler(_jwt_event(sub="intruder-999"), repository=self.repo)
        self.assertEqual(resp["statusCode"], 403)
        self.assertEqual(json.loads(resp["body"])["error"], "NOT_EVENT_PARTICIPANT")

    def test_lambda_handler_routes_post_and_get(self) -> None:
        post_resp = lambda_handler(
            _jwt_event(sub="user-0", method="POST", path="/events/evt-holiday/generate"),
            repository=self.repo,
        )
        self.assertEqual(post_resp["statusCode"], 201)

        get_resp = lambda_handler(
            _jwt_event(sub="user-0", method="GET", path="/events/evt-holiday/my-assignment"),
            repository=self.repo,
        )
        self.assertEqual(get_resp["statusCode"], 200)
        self.assertEqual(json.loads(get_resp["body"])["status"], "DRAWN")

        bad_resp = lambda_handler(
            _jwt_event(sub="user-0", method="DELETE", path="/events/evt-holiday/unknown"),
            repository=self.repo,
        )
        self.assertEqual(bad_resp["statusCode"], 404)


if __name__ == "__main__":
    unittest.main()
