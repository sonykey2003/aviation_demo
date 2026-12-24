from __future__ import annotations

import importlib
import json
import logging
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from time import monotonic

import boto3
from opentelemetry import trace
from opentelemetry.trace import SpanKind, Status, StatusCode

from straits_common.chaos import ChaosClient
from straits_common.config import env, env_int
from straits_common.health import health_payload
from straits_common.logging_setup import configure_logging

SERVICE = "boarding-pass-lambda"
VERSION = os.getenv("SERVICE_VERSION", "1.0.3")
ENVIRONMENT = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")
STARTED_AT = monotonic()
logger = logging.getLogger("boarding-pass-runner")


class _HealthHandler(BaseHTTPRequestHandler):
    active_faults: list[str] = []

    def do_GET(self):
        if self.path != "/healthz":
            self.send_response(404)
            self.end_headers()
            return
        payload = health_payload(SERVICE, VERSION, ENVIRONMENT, self.active_faults, STARTED_AT)
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        return


def _serve_health():
    server = ThreadingHTTPServer(("0.0.0.0", env_int("PORT", 8088)), _HealthHandler)
    server.serve_forever()


class FakeContext:
    function_name = env("LAMBDA_FUNCTION_NAME", "straits-air-boarding-pass")
    aws_request_id = "local-runner"


def _to_lambda_event(messages: list[dict], queue_arn: str, region: str) -> dict:
    records = []
    for msg in messages:
        message_attributes = {}
        for key, meta in msg.get("MessageAttributes", {}).items():
            message_attributes[key] = {"stringValue": meta.get("StringValue", ""), "dataType": meta.get("DataType", "String")}
        records.append(
            {
                "messageId": msg["MessageId"],
                "receiptHandle": msg["ReceiptHandle"],
                "body": msg["Body"],
                "attributes": msg.get("Attributes", {}),
                "messageAttributes": message_attributes,
                "eventSource": "aws:sqs",
                "eventSourceARN": queue_arn,
                "awsRegion": region,
            }
        )
    return {"Records": records}


def main() -> None:
    configure_logging(SERVICE)
    threading.Thread(target=_serve_health, daemon=True).start()

    endpoint = os.getenv("AWS_ENDPOINT_URL")
    region = env("AWS_REGION", "ap-southeast-1")
    session = boto3.session.Session(
        region_name=region,
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    )
    sqs = session.client("sqs", endpoint_url=endpoint) if endpoint else session.client("sqs")
    queue_name = env("BOARDING_PASS_QUEUE_NAME", "straits-air-boarding-pass")
    queue_url = os.getenv("BOARDING_PASS_QUEUE_URL") or sqs.get_queue_url(QueueName=queue_name)["QueueUrl"]
    queue_arn = sqs.get_queue_attributes(QueueUrl=queue_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]

    chaos = ChaosClient(
        service="boarding-pass-lambda",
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
    handler_mod = importlib.import_module("handler")
    cold_start_next = True
    cold_reloaded_at = 0.0
    tracer = trace.get_tracer("boarding-pass-runner")

    while True:
        faults = chaos.active_scenarios()
        _HealthHandler.active_faults = faults
        throttle = chaos.fault("throttle")
        cold = chaos.fault("coldStart")
        now = time.time()
        if cold:
            interval = int(cold.params.get("intervalSeconds", 60))
            if now - cold_reloaded_at >= interval:
                delay = int(cold.params.get("coldStartDelayMs", 1500))
                handler_mod = importlib.reload(handler_mod)
                cold_start_next = True
                cold_reloaded_at = now
                time.sleep(delay / 1000)

        if throttle:
            with tracer.start_as_current_span("straits-air-boarding-pass invoke", kind=SpanKind.SERVER) as span:
                span.set_attribute("faas.name", env("LAMBDA_FUNCTION_NAME", "straits-air-boarding-pass"))
                span.set_attribute("faas.trigger", "pubsub")
                span.set_attribute("faas.coldstart", cold_start_next)
                span.set_attribute("chaos.scenario", "lambda-throttle")
                span.set_attribute("chaos.injected", True)
                span.set_attribute("chaos.fault", "throttle")
                span.set_attribute("error.type", "TooManyRequestsException")
                span.set_status(Status(StatusCode.ERROR, "TooManyRequestsException"))
            cold_start_next = False
            time.sleep(5)
            continue

        response = sqs.receive_message(
            QueueUrl=queue_url,
            WaitTimeSeconds=10,
            MaxNumberOfMessages=5,
            MessageAttributeNames=["All"],
            AttributeNames=["All"],
        )
        messages = response.get("Messages", [])
        if not messages:
            continue

        with tracer.start_as_current_span("straits-air-boarding-pass invoke", kind=SpanKind.SERVER) as span:
            span.set_attribute("faas.name", env("LAMBDA_FUNCTION_NAME", "straits-air-boarding-pass"))
            span.set_attribute("faas.trigger", "pubsub")
            span.set_attribute("faas.coldstart", cold_start_next)
            if cold and cold_start_next:
                span.set_attribute("chaos.scenario", "lambda-cold-start")
                span.set_attribute("chaos.injected", True)
                span.set_attribute("chaos.fault", "coldStart")

            event = _to_lambda_event(messages, queue_arn, region)
            result = handler_mod.handler(event, FakeContext())
            failures = {item["itemIdentifier"] for item in result.get("batchItemFailures", [])}
            for msg in messages:
                if msg["MessageId"] not in failures:
                    sqs.delete_message(QueueUrl=queue_url, ReceiptHandle=msg["ReceiptHandle"])
            cold_start_next = False


if __name__ == "__main__":
    main()
