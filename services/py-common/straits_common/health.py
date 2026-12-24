from __future__ import annotations

from datetime import datetime, timezone
from time import monotonic
from typing import Any


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def health_payload(
    service: str,
    version: str,
    environment: str,
    active_faults: list[str],
    started_at: float,
    status: str = "ok",
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "service": service,
        "version": version,
        "status": status,
        "environment": environment,
        "activeFaults": active_faults,
        "time": _iso_now(),
        "uptimeSeconds": int(max(0.0, monotonic() - started_at)),
    }
    if details is not None:
        payload["details"] = details
    return payload
