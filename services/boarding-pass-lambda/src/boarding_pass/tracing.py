from __future__ import annotations

import json
from typing import Any

from opentelemetry import propagate


class _Getter:
    def get(self, carrier: dict[str, str], key: str):
        value = carrier.get(key)
        if value is None:
            return []
        return [value]

    def keys(self, carrier: dict[str, str]):
        return carrier.keys()


def extract_context(record: dict[str, Any], payload: dict[str, Any] | None = None):
    attrs = record.get("messageAttributes", {})
    traceparent = attrs.get("traceparent", {}).get("stringValue")
    if not traceparent and payload:
        traceparent = payload.get("traceparent")
    carrier = {"traceparent": traceparent} if traceparent else {}
    return propagate.extract(carrier, getter=_Getter())


def load_payload(record: dict[str, Any]) -> dict[str, Any]:
    return json.loads(record.get("body", "{}"))
