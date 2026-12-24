import json

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from worker.consumer import make_dlq_record, process_message


class _Future:
    def get(self, timeout=0):
        return None


class FakeProducer:
    def __init__(self):
        self.sent = []

    def send(self, topic, key, value, headers):
        self.sent.append({"topic": topic, "key": key, "value": value, "headers": headers})
        return _Future()


class FakeSns:
    def __init__(self):
        self.published = []

    def publish(self, **kwargs):
        self.published.append(kwargs)
        return {"MessageId": "mid"}


class FakeMessage:
    def __init__(self, value: bytes, headers=None):
        self.topic = "checkin.completed"
        self.partition = 1
        self.offset = 42
        self.key = b"K7Q2XZ"
        self.value = value
        self.headers = headers or []


def _valid_event_bytes():
    return json.dumps(
        {
            "eventId": "evt_1",
            "eventType": "checkin.completed",
            "eventVersion": 1,
            "occurredAt": "2026-12-24T01:02:03.456Z",
            "pnr": "K7Q2XZ",
            "passengerId": "P1",
            "passengerName": "TAN/MEI LING MS",
            "segment": {"flightNo": "SX318", "date": "2026-12-28"},
            "seat": "32A",
            "channel": "web",
            "sessionId": "cs_1",
        }
    ).encode("utf-8")


def test_dlq_record_non_utf8():
    record = make_dlq_record(FakeMessage(value=b"\xff\xfe"), "bad")
    assert record["originalValueEncoding"] == "base64"


def test_process_message_extracts_parent_context():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    trace.set_tracer_provider(provider)

    traceparent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"
    message = FakeMessage(_valid_event_bytes(), headers=[("traceparent", traceparent.encode("utf-8"))])
    sns = FakeSns()
    dlq = FakeProducer()
    committed, status = process_message(message, sns_client=sns, topic_arn="arn:test", dlq_producer=dlq, dlq_topic="dlq")
    assert committed is True
    assert status == "success"
    assert sns.published
    spans = exporter.get_finished_spans()
    assert any(s.name == "checkin.completed process" for s in spans)


def test_process_message_poison_goes_to_dlq():
    message = FakeMessage(b'{"broken": true}')
    sns = FakeSns()
    dlq = FakeProducer()
    committed, status = process_message(message, sns_client=sns, topic_arn="arn:test", dlq_producer=dlq, dlq_topic="dlq")
    assert committed is True
    assert status == "poison"
    assert dlq.sent


def test_process_message_non_object_payload_goes_to_dlq():
    message = FakeMessage(b'["not","an","object"]')
    sns = FakeSns()
    dlq = FakeProducer()
    committed, status = process_message(message, sns_client=sns, topic_arn="arn:test", dlq_producer=dlq, dlq_topic="dlq")
    assert committed is True
    assert status == "poison"
