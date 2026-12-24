from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from opentelemetry import propagate, trace
from opentelemetry.trace import SpanKind


class _Setter:
    def set(self, carrier: dict[str, str], key: str, value: str) -> None:
        carrier[key] = value


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def ensure_topic_arn(sns_client, topic_arn: str | None, topic_name: str) -> str:
    if topic_arn:
        return topic_arn
    response = sns_client.create_topic(Name=topic_name)
    return response["TopicArn"]


def publish_sns(sns_client, topic_arn: str, event: dict[str, Any], chaos_scenario: str | None = None) -> None:
    tracer = trace.get_tracer("notify-worker")
    with tracer.start_as_current_span("straits-air-checkin-events publish", kind=SpanKind.PRODUCER) as span:
        span.set_attribute("messaging.system", "aws_sns")
        span.set_attribute("messaging.destination.name", "straits-air-checkin-events")
        carrier: dict[str, str] = {}
        propagate.inject(carrier, setter=_Setter())
        message = {
            "messageType": "boarding-pass.requested",
            "messageVersion": 1,
            "eventId": event["eventId"],
            "requestedAt": _iso_now(),
            "pnr": event["pnr"],
            "passengerId": event["passengerId"],
            "passengerName": event["passengerName"],
            "memberId": event.get("memberId"),
            "segment": event["segment"],
            "seat": event["seat"],
            "channel": event["channel"],
            "sessionId": event["sessionId"],
            "traceparent": carrier.get("traceparent", ""),
        }
        attrs = {
            "traceparent": {"DataType": "String", "StringValue": carrier.get("traceparent", "")},
            "messageType": {"DataType": "String", "StringValue": "boarding-pass.requested"},
        }
        if "tracestate" in carrier:
            attrs["tracestate"] = {"DataType": "String", "StringValue": carrier["tracestate"]}
        if chaos_scenario:
            attrs["chaos-scenario"] = {"DataType": "String", "StringValue": chaos_scenario}
        sns_client.publish(TopicArn=topic_arn, Message=json.dumps(message), MessageAttributes=attrs)
