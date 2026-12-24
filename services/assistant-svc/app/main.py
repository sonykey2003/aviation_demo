from __future__ import annotations

import os
import logging
from pathlib import Path
from time import monotonic

from fastapi import FastAPI

from straits_common.chaos import ChaosClient
from straits_common.config import env, env_float, env_int
from straits_common.health import health_payload
from straits_common.http import TraceHeadersMiddleware, install_error_handlers
from straits_common.logging_setup import configure_logging

from .llm_client import LlmClient
from .retrieval import load_kb
from .routes import router

SERVICE = "assistant-svc"
VERSION = os.getenv("SERVICE_VERSION", "0.9.0")
ENVIRONMENT = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")
STARTED_AT = monotonic()
logger = logging.getLogger("assistant-svc")

configure_logging(SERVICE)

app = FastAPI(title="assistant-svc")
app.add_middleware(TraceHeadersMiddleware, service_name=SERVICE)
install_error_handlers(app, SERVICE)
app.include_router(router)


@app.on_event("startup")
def _startup():
    chaos = ChaosClient(
        service=SERVICE,
        base_url=env("CHAOS_CONTROL_URL", "http://chaos-control:8090"),
        poll_interval_ms=env_int("CHAOS_POLL_INTERVAL_MS", 5000),
        stale_after_ms=env_int("CHAOS_STALE_AFTER_MS", 15000),
    )
    chaos.start()
    chaos.on_change(
        lambda previous, current: logger.info(
            "Chaos flags updated",
            extra={"extra": {"chaos.previous": previous, "chaos.current": current}},
        )
    )
    app.state.deps = {
        "llm_client": LlmClient(
            base_url=env("LLM_BASE_URL", "http://litellm:4000/v1"),
            api_key=env("LLM_API_KEY"),
            timeout_ms=env_int("LLM_TIMEOUT_MS", 15000),
        ),
        "llm_model": env("LLM_MODEL", "straits-mock"),
        "llm_provider": env("LLM_PROVIDER", "openai"),
        "timeout_ms": env_int("LLM_TIMEOUT_MS", 15000),
        "max_tokens": env_int("LLM_MAX_TOKENS", 512),
        "price_in": env_float("LLM_PRICE_INPUT_PER_1K", 0.00025),
        "price_out": env_float("LLM_PRICE_OUTPUT_PER_1K", 0.00125),
        "booking_url": env("BOOKING_SVC_URL", "http://booking-svc:8081"),
        "loyalty_url": env("LOYALTY_SVC_URL", "http://loyalty-svc:8082"),
        "chaos": chaos,
        "eval_sample_rate": env_float("EVAL_SAMPLE_RATE", 0.2),
        "kb_docs": load_kb(Path(__file__).parent / "kb"),
    }


@app.on_event("shutdown")
def _shutdown():
    deps = getattr(app.state, "deps", {})
    chaos = deps.get("chaos")
    if chaos:
        chaos.stop()


@app.get("/healthz")
def healthz():
    deps = getattr(app.state, "deps", {})
    chaos = deps.get("chaos")
    return health_payload(SERVICE, VERSION, ENVIRONMENT, chaos.active_scenarios() if chaos else [], STARTED_AT)
