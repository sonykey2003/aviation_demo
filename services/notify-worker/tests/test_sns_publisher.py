import json

from worker.sns_publisher import publish_sns


class FakeSns:
    def __init__(self):
        self.payload = None

    def publish(self, **kwargs):
        self.payload = kwargs
        return {"MessageId": "1"}


def test_publish_message_attributes():
    sns = FakeSns()
    event = {
        "eventId": "evt_1",
        "pnr": "K7Q2XZ",
        "passengerId": "P1",
        "passengerName": "TAN/MEI LING MS",
        "memberId": "SM10000001",
        "segment": {"flightNo": "SX318", "date": "2026-12-28"},
        "seat": "32A",
        "channel": "web",
        "sessionId": "cs_1",
    }
    publish_sns(sns, "arn:test", event, "kafka-poison-message")
    attrs = sns.payload["MessageAttributes"]
    assert "traceparent" in attrs
    assert attrs["messageType"]["StringValue"] == "boarding-pass.requested"
    body = json.loads(sns.payload["Message"])
    assert body["pnr"] == "K7Q2XZ"
