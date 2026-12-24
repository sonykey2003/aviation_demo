from __future__ import annotations

import json
from typing import Any


REQUIRED_FIELDS = {
    "eventId",
    "eventType",
    "eventVersion",
    "occurredAt",
    "pnr",
    "passengerId",
    "passengerName",
    "segment",
    "seat",
    "channel",
    "sessionId",
}


def parse_checkin_event(raw: bytes) -> tuple[dict[str, Any] | None, str | None]:
    try:
        decoded = raw.decode("utf-8")
    except UnicodeDecodeError:
        return None, "invalid utf-8"
    try:
        payload = json.loads(decoded)
    except json.JSONDecodeError:
        return None, "invalid json"
    if not isinstance(payload, dict):
        return None, "invalid payload type"
    if payload.get("eventType") != "checkin.completed":
        return None, "invalid eventType"
    if payload.get("eventVersion") != 1:
        return None, "invalid eventVersion"
    missing = [field for field in REQUIRED_FIELDS if field not in payload]
    if missing:
        return None, f"missing required field: {missing[0]}"
    return payload, None
