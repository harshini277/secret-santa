"""Builds targeted DynamoDB notification items for affected participants only.

Notifications strictly avoid revealing who withdrew, previous recipients,
or other participants' assignments.
"""

from __future__ import annotations

import uuid
from typing import Any, Optional


def build_notification_item(
    *,
    event_id: str,
    user_id: str,
    notification_type: str,
    draw_id: Optional[str],
    created_at: str,
    notification_id: Optional[str] = None,
) -> dict[str, Any]:
    nid = notification_id or f"ntf-{uuid.uuid4().hex[:16]}"

    if notification_type == "ASSIGNMENT_UPDATED":
        title = "Your Secret Santa match changed"
        message = (
            "A participant withdrew from the event, so you have been matched with a new "
            "recipient. Open your wishlist dashboard to view their gift preferences."
        )
    elif notification_type == "EVENT_REDRAWN":
        title = "Secret Santa draw was updated"
        message = (
            "Because of a participant withdrawal, a fresh draw was required and your "
            "assigned recipient has changed. Open your dashboard to check their wishlist."
        )
    elif notification_type == "EVENT_RESET":
        title = "Secret Santa draw paused"
        message = (
            "A participant withdrew and there are no longer enough active participants "
            "to keep the draw active. Assignments have been cleared until more people join."
        )
    else:
        raise ValueError(f"Unsupported notification type: {notification_type}")

    return {
        "PK": f"EVENT#{event_id}",
        "SK": f"NOTIFICATION#{user_id}#{created_at}#{nid}",
        "entityType": "NOTIFICATION",
        "notificationId": nid,
        "eventId": event_id,
        "userId": user_id,
        "type": notification_type,
        "title": title,
        "message": message,
        "read": False,
        "drawId": draw_id,
        "createdAt": created_at,
        "readAt": None,
    }
