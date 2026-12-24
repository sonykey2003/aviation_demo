from __future__ import annotations

from datetime import datetime, timezone


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def persist_pass(table, item: dict) -> None:
    table.put_item(Item=item)


def update_session(table, session_id: str) -> None:
    table.update_item(
        Key={"sessionId": session_id},
        UpdateExpression="SET #status=:status, updatedAt=:updatedAt",
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={":status": "BOARDING_PASS_ISSUED", ":updatedAt": _iso_now()},
    )
