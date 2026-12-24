from __future__ import annotations

import secrets

from opentelemetry import trace


def trace_id_hex() -> str:
    span = trace.get_current_span()
    ctx = span.get_span_context()
    if not ctx.is_valid:
        return ""
    return f"{ctx.trace_id:032x}"


def new_hex_id(length: int) -> str:
    return secrets.token_hex(length // 2)


def fnv1a32(value: str) -> int:
    h = 0x811C9DC5
    for b in value.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h
