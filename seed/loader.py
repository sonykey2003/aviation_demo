from __future__ import annotations

import os
import time
from typing import Any
from urllib import error, request

import boto3


def wait_for_health(urls: list[str], timeout_seconds: int = 300) -> None:
    deadline = time.time() + timeout_seconds
    pending = set(urls)
    while pending:
        for url in list(pending):
            try:
                with request.urlopen(f"{url}/healthz", timeout=3) as resp:
                    if 200 <= resp.status < 300:
                        pending.remove(url)
            except Exception:
                pass
        if not pending:
            return
        if time.time() >= deadline:
            raise TimeoutError(f"Services not healthy in time: {sorted(pending)}")
        time.sleep(2)


def post_json(url: str, payload: dict[str, Any], admin_token: str) -> dict[str, Any]:
    req = request.Request(
        url,
        method="POST",
        data=__import__("json").dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Accept": "application/json",
            "X-Admin-Token": admin_token,
        },
    )
    try:
        with request.urlopen(req, timeout=30) as resp:
            return __import__("json").loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        raise RuntimeError(f"Seed endpoint failed {url}: {exc.code} {body}") from exc


def run_loader(data: dict[str, Any]) -> dict[str, Any]:
    booking = os.getenv("BOOKING_SVC_URL", "http://booking-svc:8081")
    loyalty = os.getenv("LOYALTY_SVC_URL", "http://loyalty-svc:8082")
    fares = os.getenv("LEGACY_FARES_URL", "http://legacy-fares:8085")
    token = os.getenv("INTERNAL_ADMIN_TOKEN", "")
    if not token:
        raise RuntimeError("INTERNAL_ADMIN_TOKEN is required")
    wait_for_health([booking, loyalty, fares])
    out = {
        "booking": post_json(f"{booking}/internal/admin/seed", data["bookingSeed"], token),
        "fares": post_json(f"{fares}/internal/admin/seed", data["faresSeed"], token),
        "loyalty": post_json(f"{loyalty}/internal/admin/seed", data["loyaltySeed"], token),
    }
    _seed_kiosk_sessions(data["kioskSessions"])
    out["kioskSessions"] = len(data["kioskSessions"])
    return out


def _seed_kiosk_sessions(items: list[dict[str, Any]]) -> None:
    table_name = os.getenv("KIOSK_SESSIONS_TABLE", "straits-air-kiosk-sessions")
    kwargs: dict[str, Any] = {"region_name": os.getenv("AWS_REGION", "ap-southeast-1")}
    endpoint = os.getenv("AWS_ENDPOINT_URL", "").strip()
    if endpoint:
        kwargs["endpoint_url"] = endpoint
    resource = boto3.resource("dynamodb", **kwargs)
    table = resource.Table(table_name)
    with table.batch_writer(overwrite_by_pkeys=["sessionId"]) as writer:
        for item in items:
            writer.put_item(Item=item)

