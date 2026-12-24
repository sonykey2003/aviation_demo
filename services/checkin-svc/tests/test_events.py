import json

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider

from app.events import _poison, build_event, publish


class _Future:
    def get(self, timeout=0):
        return None


class FakeProducer:
    def __init__(self):
        self.sent = []

    def send(self, topic, key, value, headers):
        self.sent.append({"topic": topic, "key": key, "value": value, "headers": dict(headers)})
        return _Future()


def _sample_event():
    booking = {
        "pnr": "K7Q2XZ",
        "segments": [
            {
                "flightNo": "SX318",
                "date": "2026-12-28",
                "origin": "SIN",
                "destination": "LHR",
                "departure": "2026-12-28T23:35:00+08:00",
                "terminal": "3",
                "cabin": "economy",
            }
        ],
    }
    passenger = {
        "passengerId": "P1",
        "firstName": "Mei Ling",
        "lastName": "Tan",
        "title": "MS",
        "memberId": "SM10000001",
    }
    return build_event(
        booking=booking,
        passenger=passenger,
        seat="32A",
        channel="web",
        session_id="cs_123",
        gate="B6",
    )


def test_poison_variants():
    event = _sample_event()
    malformed = _poison(event, "malformed-json")
    assert malformed.decode("utf-8", errors="ignore")
    assert len(malformed) <= 40

    missing = json.loads(_poison(event, "missing-fields").decode("utf-8"))
    assert "pnr" not in missing and "seat" not in missing and "segment" not in missing


def test_publish_injects_traceparent():
    trace.set_tracer_provider(TracerProvider())
    producer = FakeProducer()
    injected = publish(producer, "checkin.completed", _sample_event())
    assert injected is False
    headers = producer.sent[0]["headers"]
    assert "traceparent" in headers
    assert headers["traceparent"].decode("utf-8").startswith("00-")


def test_publish_respects_poison_probability():
    class Fault:
        scenario = "kafka-poison-message"
        flag_key = "poisonMessage"

        def __init__(self, probability: float):
            self.params = {"kind": "malformed-json", "probability": probability}

    producer = FakeProducer()
    not_injected = publish(producer, "checkin.completed", _sample_event(), Fault(0.0))
    assert not_injected is False
    assert "chaos-scenario" not in producer.sent[0]["headers"]

    producer2 = FakeProducer()
    injected = publish(producer2, "checkin.completed", _sample_event(), Fault(1.0))
    assert injected is True
    assert producer2.sent[0]["headers"]["chaos-scenario"] == b"kafka-poison-message"
