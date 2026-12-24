from __future__ import annotations

import json
import logging
import os
import sys
from datetime import datetime, timezone
from typing import Any

from opentelemetry import trace


class JsonLineFormatter(logging.Formatter):
    def __init__(self, service: str):
        super().__init__()
        self._service = service
        self._version = os.getenv("SERVICE_VERSION", "unknown")
        self._environment = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")

    def format(self, record: logging.LogRecord) -> str:
        span = trace.get_current_span()
        ctx = span.get_span_context()
        trace_id = f"{ctx.trace_id:032x}" if ctx.is_valid else ""
        span_id = f"{ctx.span_id:016x}" if ctx.is_valid else ""

        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "level": record.levelname.upper(),
            "service": self._service,
            "version": self._version,
            "environment": self._environment,
            "logger": record.name,
            "message": record.getMessage(),
            "trace_id": trace_id,
            "span_id": span_id,
        }
        extra = getattr(record, "extra", None)
        if isinstance(extra, dict):
            payload.update(extra)
        if record.exc_info:
            payload["error.type"] = record.exc_info[0].__name__
            payload["error.message"] = str(record.exc_info[1])
            payload["error.stack"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=True)


def configure_logging(service: str) -> None:
    level = os.getenv("LOG_LEVEL", "info").upper()
    root = logging.getLogger()
    root.setLevel(level)
    handler = None
    for existing in root.handlers:
        if isinstance(existing.formatter, JsonLineFormatter):
            handler = existing
            break
    if handler is None:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonLineFormatter(service))
        root.addHandler(handler)

    for logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uvicorn_logger = logging.getLogger(logger_name)
        uvicorn_logger.handlers = [handler]
        uvicorn_logger.propagate = False
        uvicorn_logger.setLevel(level)
