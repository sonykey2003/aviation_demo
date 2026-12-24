from __future__ import annotations

import secrets
import time
from datetime import datetime, timezone
from typing import Any

from boto3.dynamodb.conditions import Key


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _ttl(days: int = 30) -> int:
    return int(time.time()) + days * 24 * 3600


def new_session_id() -> str:
    return f"cs_{secrets.token_hex(10)}"


def create_session(
    table,
    pnr: str,
    channel: str,
    passenger_ids: list[str],
    trace_id: str,
    last_name: str,
) -> str:
    session_id = new_session_id()
    now = _now_iso()
    item = {
        "sessionId": session_id,
        "pnr": pnr,
        "lastName": last_name,
        "channel": channel,
        "airport": "SIN",
        "status": "STARTED",
        "passengerIds": passenger_ids,
        "passengerCount": len(passenger_ids),
        "startedAt": now,
        "updatedAt": now,
        "traceId": trace_id,
        "expiresAt": _ttl(),
    }
    table.put_item(Item=item)
    return session_id


def get_session(table, session_id: str) -> dict[str, Any] | None:
    response = table.get_item(Key={"sessionId": session_id})
    return response.get("Item")


def update_session_status(table, session_id: str, status: str, passenger_ids: list[str] | None = None) -> None:
    now = _now_iso()
    updates = "SET #status=:status, updatedAt=:updatedAt"
    values = {":status": status, ":updatedAt": now}
    names = {"#status": "status"}
    if passenger_ids is not None:
        updates += ", passengerIds=:passengerIds"
        values[":passengerIds"] = passenger_ids
    table.update_item(
        Key={"sessionId": session_id},
        UpdateExpression=updates,
        ExpressionAttributeValues=values,
        ExpressionAttributeNames=names,
    )


def list_boarding_passes(table, pnr: str, passenger_ids: set[str]) -> list[dict[str, Any]]:
    response = table.query(KeyConditionExpression=Key("pnr").eq(pnr))
    items = response.get("Items", [])
    return [item for item in items if item.get("passengerId") in passenger_ids]
