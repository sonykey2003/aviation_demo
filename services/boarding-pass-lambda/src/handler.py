from __future__ import annotations

import os
from typing import Any

import boto3

from boarding_pass.core import build_boarding_pass, validate_request
from boarding_pass.store import persist_pass, update_session
from boarding_pass.tracing import extract_context, load_payload

try:
    from opentelemetry import metrics, trace
    from opentelemetry.trace import Link, SpanKind, Status, StatusCode
except Exception:  # pragma: no cover
    metrics = None
    trace = None
    Link = None
    SpanKind = None
    Status = None
    StatusCode = None


_session = boto3.session.Session(
    region_name=os.getenv("AWS_REGION", "ap-southeast-1"),
    aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
    aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
)
_dynamodb = _session.resource("dynamodb", endpoint_url=os.getenv("AWS_ENDPOINT_URL"))
_boarding_table = _dynamodb.Table(os.getenv("BOARDING_PASS_TABLE", "straits-air-boarding-passes"))
_session_table = _dynamodb.Table(os.getenv("KIOSK_SESSIONS_TABLE", "straits-air-kiosk-sessions"))
_function_name = os.getenv("LAMBDA_FUNCTION_NAME", "straits-air-boarding-pass")
_chaos_scenario = os.getenv("CHAOS_SCENARIO", "")
issued_counter = metrics.get_meter("boarding-pass-lambda").create_counter("boarding_pass.issued") if metrics else None


def _trace_id() -> str:
    if not trace:
        return ""
    ctx = trace.get_current_span().get_span_context()
    if not ctx.is_valid:
        return ""
    return f"{ctx.trace_id:032x}"


def handler(event: dict[str, Any], context: Any):
    tracer = trace.get_tracer("boarding-pass-lambda") if trace else None
    failures: list[dict[str, str]] = []
    records = event.get("Records", [])
    invocation_ctx = trace.get_current_span().get_span_context() if trace else None
    for record in records:
        message_id = record.get("messageId", "")
        payload_hint = None
        try:
            payload_hint = load_payload(record)
        except Exception:
            payload_hint = None
        links = [Link(invocation_ctx)] if trace and invocation_ctx and invocation_ctx.is_valid else None
        span_cm = tracer.start_as_current_span(
            "straits-air-boarding-pass process",
            context=extract_context(record, payload_hint),
            links=links,
            kind=SpanKind.CONSUMER,
        ) if tracer else None
        if span_cm:
            span_cm.__enter__()
            span = trace.get_current_span()
            span.set_attribute("messaging.system", "aws_sqs")
            span.set_attribute("messaging.destination.name", os.getenv("BOARDING_PASS_QUEUE_NAME", "straits-air-boarding-pass"))
            span.set_attribute("messaging.operation.type", "process")
            span.set_attribute("messaging.message.id", message_id)
            span.set_attribute("faas.name", _function_name)
            if _chaos_scenario:
                span.set_attribute("chaos.scenario", _chaos_scenario)
                span.set_attribute("chaos.injected", True)
                span.set_attribute("chaos.fault", "coldStart")
        try:
            payload = load_payload(record)
            ok, reason = validate_request(payload)
            if not ok:
                failures.append({"itemIdentifier": message_id})
                if trace:
                    trace.get_current_span().set_status(Status(StatusCode.ERROR, reason))
                continue
            if trace:
                span = trace.get_current_span()
                span.set_attribute("booking.pnr", payload.get("pnr", ""))
                span.set_attribute("passenger.id", payload.get("passengerId", ""))
                segment = payload.get("segment", {})
                if isinstance(segment, dict):
                    span.set_attribute("flight.number", str(segment.get("flightNo", "")))
            bp = build_boarding_pass(payload, _trace_id())
            persist_pass(_boarding_table, bp)
            update_session(_session_table, payload["sessionId"])
            if issued_counter is not None:
                issued_counter.add(1, {"booking.cabin": str(bp.get("cabin", ""))})
        except Exception as exc:
            failures.append({"itemIdentifier": message_id})
            if trace:
                trace.get_current_span().set_status(Status(StatusCode.ERROR, str(exc)))
        finally:
            if span_cm:
                span_cm.__exit__(None, None, None)
    return {"batchItemFailures": failures}
