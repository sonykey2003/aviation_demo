from __future__ import annotations

import base64
import json
import time
from datetime import datetime, timezone
from typing import Any

from opentelemetry import metrics, propagate, trace
from opentelemetry.trace import Status, StatusCode
from opentelemetry.trace import SpanKind

from straits_common.chaos import mark_span

from .lag import apply_lag
from .sns_publisher import publish_sns
from .validation import parse_checkin_event


class _Getter:
    def get(self, carrier: dict[str, str], key: str):
        value = carrier.get(key)
        if value is None:
            return []
        return [value]

    def keys(self, carrier: dict[str, str]):
        return carrier.keys()


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _decode_headers(headers: list[tuple[str, bytes]] | None) -> dict[str, str]:
    result: dict[str, str] = {}
    for key, value in headers or []:
        try:
            result[key] = value.decode("utf-8")
        except Exception:
            continue
    return result


meter = metrics.get_meter("notify-worker")
processed_counter = meter.create_counter("notify.events.processed")
lag_histogram = meter.create_histogram("notify.event.lag_ms", unit="ms")


def make_dlq_record(message, reason: str) -> dict[str, Any]:
    try:
        value = message.value.decode("utf-8")
        encoding = "utf-8"
    except UnicodeDecodeError:
        value = base64.b64encode(message.value).decode("ascii")
        encoding = "base64"
    return {
        "failedAt": _iso_now(),
        "consumerGroup": "notify-worker",
        "error": {"type": "ValidationError", "message": reason},
        "originalTopic": message.topic,
        "originalPartition": message.partition,
        "originalOffset": message.offset,
        "originalKey": message.key.decode("utf-8") if message.key else "",
        "originalValue": value,
        "originalValueEncoding": encoding,
    }


def process_message(
    message,
    *,
    sns_client,
    topic_arn: str,
    dlq_producer,
    dlq_topic: str,
    chaos_fault=None,
) -> tuple[bool, str]:
    headers = _decode_headers(getattr(message, "headers", None))
    context = propagate.extract(headers, getter=_Getter())
    tracer = trace.get_tracer("notify-worker")
    with tracer.start_as_current_span("checkin.completed process", context=context, kind=SpanKind.CONSUMER) as span:
        span.set_attribute("messaging.system", "kafka")
        span.set_attribute("messaging.destination.name", message.topic)
        span.set_attribute("messaging.operation.type", "process")
        span.set_attribute("messaging.consumer.group.name", "notify-worker")
        span.set_attribute("messaging.kafka.offset", message.offset)
        span.set_attribute("messaging.destination.partition.id", message.partition)
        if chaos_fault:
            mark_span(span, chaos_fault, mode=str(chaos_fault.params.get("mode", "slow")))
        pause_mode, _ = apply_lag(chaos_fault)
        if pause_mode:
            return False, "paused"

        payload, error = parse_checkin_event(message.value)
        if error:
            if headers.get("chaos-scenario"):
                span.set_attribute("chaos.scenario", headers["chaos-scenario"])
            dlq_record = make_dlq_record(message, error)
            dlq_headers = list(getattr(message, "headers", []))
            dlq_headers.append(("dlq-reason", error.encode("utf-8")))
            dlq_producer.send(
                dlq_topic,
                key=message.key,
                value=json.dumps(dlq_record).encode("utf-8"),
                headers=dlq_headers,
            ).get(timeout=5)
            span.set_status(Status(StatusCode.ERROR, error))
            processed_counter.add(1, {"result": "poison"})
            return True, "poison"

        span.set_attribute("booking.pnr", payload.get("pnr", ""))
        span.set_attribute("passenger.id", payload.get("passengerId", ""))
        segment = payload.get("segment", {})
        if isinstance(segment, dict):
            span.set_attribute("flight.number", str(segment.get("flightNo", "")))

        try:
            publish_sns(sns_client, topic_arn, payload, headers.get("chaos-scenario"))
        except Exception as exc:
            span.set_status(Status(StatusCode.ERROR, str(exc)))
            processed_counter.add(1, {"result": "error"})
            raise
        lag_ms = int(max(0, (time.time() - datetime.fromisoformat(payload["occurredAt"].replace("Z", "+00:00")).timestamp()) * 1000))
        span.set_attribute("notify.event.lag_ms", lag_ms)
        lag_histogram.record(lag_ms)
        processed_counter.add(1, {"result": "success"})
        return True, "success"
