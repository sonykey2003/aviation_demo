from __future__ import annotations

import os
from time import monotonic

import boto3
from fastapi import FastAPI
from opentelemetry import metrics
import logging

from straits_common.chaos import ChaosClient
from straits_common.config import env, env_int
from straits_common.health import health_payload
from straits_common.http import TraceHeadersMiddleware, install_error_handlers
from straits_common.ids import trace_id_hex
from straits_common.logging_setup import configure_logging

from .booking_client import BookingClient
from .kafka_producer import build_producer
from .routes import router


SERVICE = "checkin-svc"
VERSION = os.getenv("SERVICE_VERSION", "1.8.1")
ENVIRONMENT = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")
STARTED_AT = monotonic()

configure_logging(SERVICE)
logger = logging.getLogger("checkin-svc")

app = FastAPI(title="checkin-svc")
app.add_middleware(TraceHeadersMiddleware, service_name=SERVICE)
install_error_handlers(app, SERVICE)
app.include_router(router)


@app.on_event("startup")
def _startup() -> None:
    endpoint = os.getenv("AWS_ENDPOINT_URL")
    session = boto3.session.Session(
        region_name=env("AWS_REGION", "ap-southeast-1"),
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    )
    dynamodb = session.resource("dynamodb", endpoint_url=endpoint) if endpoint else session.resource("dynamodb")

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
    meter = metrics.get_meter(SERVICE)

    app.state.deps = {
        "topic": env("KAFKA_TOPIC_CHECKIN_COMPLETED", "checkin.completed"),
        "producer": build_producer(env("KAFKA_BOOTSTRAP_SERVERS", "redpanda:9092")),
        "checkin_completed_counter": meter.create_counter("checkin.completed"),
        "booking_client": BookingClient(env("BOOKING_SVC_URL", "http://booking-svc:8081")),
        "sessions_table": dynamodb.Table(env("KIOSK_SESSIONS_TABLE", "straits-air-kiosk-sessions")),
        "boarding_table": dynamodb.Table(env("BOARDING_PASS_TABLE", "straits-air-boarding-passes")),
        "chaos": chaos,
        "trace_id_fn": trace_id_hex,
    }


@app.on_event("shutdown")
def _shutdown() -> None:
    chaos = getattr(app.state, "deps", {}).get("chaos")
    if chaos:
        chaos.stop()


@app.get("/healthz")
def healthz():
    deps = getattr(app.state, "deps", {})
    chaos = deps.get("chaos")
    active_faults = chaos.active_scenarios() if chaos else []
    return health_payload(
        service=SERVICE,
        version=VERSION,
        environment=ENVIRONMENT,
        active_faults=active_faults,
        started_at=STARTED_AT,
    )
