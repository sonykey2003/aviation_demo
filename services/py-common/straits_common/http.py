from __future__ import annotations

from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from opentelemetry import trace
from starlette.exceptions import HTTPException as StarletteHTTPException

from .ids import trace_id_hex


class ApiError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
        chaos: str | None = None,
    ):
        self.status = status
        self.code = code
        self.message = message
        self.details = details
        self.chaos = chaos
        super().__init__(message)


def _error_payload(
    *,
    service: str,
    status: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
    chaos: str | None = None,
) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "status": status,
            "traceId": trace_id_hex(),
            "service": service,
            "chaos": chaos,
            "details": details,
        }
    }


def _response_headers(request: Request, service: str) -> dict[str, str]:
    span = trace.get_current_span()
    ctx = span.get_span_context()
    trace_id = f"{ctx.trace_id:032x}" if ctx.is_valid else ""
    span_id = f"{ctx.span_id:016x}" if ctx.is_valid else ""
    headers = {
        "X-Trace-Id": trace_id,
        "X-Service-Name": service,
        "Server-Timing": f'traceparent;desc="00-{trace_id}-{span_id}-01"',
    }
    scenario = getattr(request.state, "chaos_scenario", None)
    if scenario:
        headers["X-Chaos-Scenario"] = str(scenario)
    return headers


class TraceHeadersMiddleware:
    def __init__(self, app: FastAPI, service_name: str):
        self.app = app
        self._service_name = service_name

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                span = trace.get_current_span()
                ctx = span.get_span_context()
                trace_id = f"{ctx.trace_id:032x}" if ctx.is_valid else ""
                span_id = f"{ctx.span_id:016x}" if ctx.is_valid else ""
                headers = list(message.get("headers", []))

                def upsert(name: str, value: str) -> None:
                    key = name.lower().encode("latin-1")
                    encoded_value = value.encode("latin-1")
                    headers[:] = [(k, v) for (k, v) in headers if k.lower() != key]
                    headers.append((key, encoded_value))

                upsert("X-Trace-Id", trace_id)
                upsert("X-Service-Name", self._service_name)
                upsert("Server-Timing", f'traceparent;desc="00-{trace_id}-{span_id}-01"')
                state = scope.get("state", {})
                scenario = state.get("chaos_scenario") if isinstance(state, dict) else None
                if scenario:
                    upsert("X-Chaos-Scenario", str(scenario))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_headers)


def install_error_handlers(app: FastAPI, service: str) -> None:
    @app.exception_handler(ApiError)
    async def _api_error_handler(request: Request, exc: ApiError):
        return JSONResponse(
            status_code=exc.status,
            headers=_response_headers(request, service),
            content=_error_payload(
                service=service,
                status=exc.status,
                code=exc.code,
                message=exc.message,
                details=exc.details,
                chaos=exc.chaos,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_handler(request: Request, exc: RequestValidationError):
        fields: dict[str, str] = {}
        for error in exc.errors():
            path = ".".join([str(part) for part in error.get("loc", []) if part != "body"])
            fields[path or "body"] = error.get("msg", "invalid value")
        return JSONResponse(
            status_code=400,
            headers=_response_headers(request, service),
            content=_error_payload(
                service=service,
                status=400,
                code="VALIDATION_ERROR",
                message="Request validation failed",
                details={"fields": fields},
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_exception_handler(request: Request, exc: StarletteHTTPException):
        status = int(exc.status_code)
        code = "HTTP_ERROR"
        message = str(exc.detail) if isinstance(exc.detail, str) else HTTPStatus(status).phrase
        if status == 404:
            code = "NOT_FOUND"
            message = "Not Found"
        elif status == 405:
            code = "METHOD_NOT_ALLOWED"
            message = "Method Not Allowed"
        return JSONResponse(
            status_code=status,
            headers=_response_headers(request, service),
            content=_error_payload(
                service=service,
                status=status,
                code=code,
                message=message,
            ),
        )

    @app.exception_handler(Exception)
    async def _exception_handler(request: Request, exc: Exception):
        return JSONResponse(
            status_code=500,
            headers=_response_headers(request, service),
            content=_error_payload(
                service=service,
                status=500,
                code="INTERNAL_ERROR",
                message=str(exc) or "Internal server error",
            ),
        )
