from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from opentelemetry import propagate, trace
from opentelemetry.trace import SpanKind

from straits_common.chaos import Fault, should_inject


class _CarrierSetter:
    def set(self, carrier: dict[str, str], key: str, value: str) -> None:
        carrier[key] = value


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def build_event(
    *,
    booking: dict[str, Any],
    passenger: dict[str, Any],
    seat: str,
    channel: str,
    session_id: str,
    gate: str,
) -> dict[str, Any]:
    segment = booking["segments"][0]
    return {
        "eventId": str(uuid.uuid4()),
        "eventType": "checkin.completed",
        "eventVersion": 1,
        "occurredAt": _iso_now(),
        "pnr": booking["pnr"],
        "passengerId": passenger["passengerId"],
        "passengerName": f"{passenger['lastName']}/{passenger['firstName']} {passenger['title']}".upper(),
        "memberId": passenger.get("memberId"),
        "segment": {
            "flightNo": segment["flightNo"],
            "date": segment["date"],
            "origin": segment["origin"],
            "destination": segment["destination"],
            "departure": segment["departure"],
            "gate": gate,
            "terminal": segment["terminal"],
            "cabin": segment["cabin"],
        },
        "seat": seat,
        "channel": channel,
        "sessionId": session_id,
    }


def _poison(event: dict[str, Any], kind: str) -> bytes:
    raw = json.dumps(event).encode("utf-8")
    if kind == "malformed-json":
        return raw[:40]
    broken = dict(event)
    broken.pop("pnr", None)
    broken.pop("seat", None)
    broken.pop("segment", None)
    return json.dumps(broken).encode("utf-8")


def publish(producer, topic: str, event: dict[str, Any], fault: Fault | None = None) -> bool:
    tracer = trace.get_tracer("checkin-svc")
    with tracer.start_as_current_span("checkin.completed publish", kind=SpanKind.PRODUCER) as span:
        span.set_attribute("messaging.system", "kafka")
        span.set_attribute("messaging.destination.name", topic)
        span.set_attribute("messaging.operation.type", "send")
        span.set_attribute("messaging.kafka.message.key", event["pnr"])
        span.set_attribute("booking.pnr", event["pnr"])
        span.set_attribute("passenger.id", event["passengerId"])
        carrier: dict[str, str] = {}
        propagate.inject(carrier, setter=_CarrierSetter())
        payload = json.dumps(event).encode("utf-8")
        headers = [
            ("traceparent", carrier["traceparent"].encode("utf-8")),
            ("content-type", b"application/json"),
            ("event-type", b"checkin.completed"),
        ]
        if "tracestate" in carrier:
            headers.append(("tracestate", carrier["tracestate"].encode("utf-8")))
        injected = False
        if fault is not None and should_inject(float(fault.params.get("probability", 0.3))):
            payload = _poison(event, str(fault.params.get("kind", "malformed-json")))
            headers.append(("chaos-scenario", fault.scenario.encode("utf-8")))
            span.set_attribute("chaos.scenario", fault.scenario)
            span.set_attribute("chaos.injected", True)
            span.set_attribute("chaos.fault", fault.flag_key)
            injected = True
        producer.send(topic, key=event["pnr"].encode("utf-8"), value=payload, headers=headers).get(timeout=5)
        return injected
