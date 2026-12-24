from __future__ import annotations

import json
import logging
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from time import monotonic

import boto3
from kafka import KafkaConsumer, KafkaProducer, TopicPartition
from opentelemetry import trace

from straits_common.chaos import ChaosClient, mark_span
from straits_common.config import env, env_int
from straits_common.health import health_payload
from straits_common.logging_setup import configure_logging

from .consumer import process_message
from .sns_publisher import ensure_topic_arn

SERVICE = "notify-worker"
VERSION = os.getenv("SERVICE_VERSION", "1.2.0")
ENVIRONMENT = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")
STARTED_AT = monotonic()
logger = logging.getLogger("notify-worker")


class _HealthHandler(BaseHTTPRequestHandler):
    state = {"activeFaults": [], "paused": False, "lastOffsetCommitted": -1}

    def do_GET(self):
        if self.path != "/healthz":
            self.send_response(404)
            self.end_headers()
            return
        payload = health_payload(
            service=SERVICE,
            version=VERSION,
            environment=ENVIRONMENT,
            active_faults=list(self.state["activeFaults"]),
            started_at=STARTED_AT,
            details={"paused": self.state["paused"], "lastOffsetCommitted": self.state["lastOffsetCommitted"]},
        )
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        return


def _serve_health(port: int):
    server = ThreadingHTTPServer(("0.0.0.0", port), _HealthHandler)
    server.serve_forever()


def _emit_pause_state_span(tracer, fault, state: str) -> None:
    with tracer.start_as_current_span("chaos.inject") as span:
        mark_span(span, fault)
        span.set_attribute("chaos.state", state)


def main() -> None:
    configure_logging(SERVICE)
    threading.Thread(target=_serve_health, args=(env_int("PORT", 8086),), daemon=True).start()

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
    topic = env("KAFKA_TOPIC_CHECKIN_COMPLETED", "checkin.completed")
    dlq_topic = env("KAFKA_TOPIC_CHECKIN_DLQ", "checkin.completed.dlq")
    consumer = KafkaConsumer(
        topic,
        bootstrap_servers=env("KAFKA_BOOTSTRAP_SERVERS", "redpanda:9092"),
        enable_auto_commit=False,
        auto_offset_reset="earliest",
        max_poll_records=10,
        max_poll_interval_ms=env_int("KAFKA_MAX_POLL_INTERVAL_MS", 600000),
        group_id=env("KAFKA_CONSUMER_GROUP", "notify-worker"),
    )
    dlq_producer = KafkaProducer(bootstrap_servers=env("KAFKA_BOOTSTRAP_SERVERS", "redpanda:9092"), acks="all")

    session = boto3.session.Session(
        region_name=env("AWS_REGION", "ap-southeast-1"),
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    )
    endpoint = os.getenv("AWS_ENDPOINT_URL")
    sns = session.client("sns", endpoint_url=endpoint) if endpoint else session.client("sns")
    topic_arn = ensure_topic_arn(sns, os.getenv("SNS_TOPIC_ARN"), env("SNS_TOPIC_NAME", "straits-air-checkin-events"))

    tracer = trace.get_tracer("notify-worker")
    paused_active = False
    paused_fault = None
    while True:
        paused = chaos.fault("consumerLag")
        _HealthHandler.state["activeFaults"] = chaos.active_scenarios()
        assignment = list(consumer.assignment())
        if paused and str(paused.params.get("mode")) == "paused":
            if not paused_active:
                _emit_pause_state_span(tracer, paused, "started")
                paused_active = True
                paused_fault = paused
            messages = consumer.poll(timeout_ms=1000)
            for tp, records in messages.items():
                if records:
                    consumer.seek(tp, records[0].offset)
            assignment = list(consumer.assignment())
            if assignment:
                consumer.pause(*assignment)
            _HealthHandler.state["paused"] = True
            continue
        if paused_active and paused_fault is not None:
            _emit_pause_state_span(tracer, paused_fault, "stopped")
            paused_active = False
            paused_fault = None
        if assignment:
            consumer.resume(*assignment)
        _HealthHandler.state["paused"] = False

        messages = consumer.poll(timeout_ms=1000)
        had_error = False
        for _, records in messages.items():
            for record in records:
                try:
                    committed, _ = process_message(
                        record,
                        sns_client=sns,
                        topic_arn=topic_arn,
                        dlq_producer=dlq_producer,
                        dlq_topic=dlq_topic,
                        chaos_fault=paused,
                    )
                    if committed:
                        consumer.commit()
                        _HealthHandler.state["lastOffsetCommitted"] = record.offset
                except Exception:
                    consumer.seek(TopicPartition(record.topic, record.partition), record.offset)
                    had_error = True
                    break
            if had_error:
                break
        if had_error:
            time.sleep(2)


if __name__ == "__main__":
    main()
