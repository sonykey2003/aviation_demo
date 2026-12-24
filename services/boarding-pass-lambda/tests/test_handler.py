import importlib
import json
import os

import boto3
from moto import mock_aws


def _record(message_id: str, body: dict, traceparent: str | None = None):
    attrs = {}
    if traceparent:
        attrs["traceparent"] = {"stringValue": traceparent, "dataType": "String"}
    return {
        "messageId": message_id,
        "receiptHandle": "rh",
        "body": json.dumps(body),
        "attributes": {},
        "messageAttributes": attrs,
        "eventSource": "aws:sqs",
        "eventSourceARN": "arn",
        "awsRegion": "ap-southeast-1",
    }


@mock_aws
def test_handler_partial_failures(monkeypatch):
    monkeypatch.setenv("AWS_REGION", "ap-southeast-1")
    monkeypatch.setenv("BOARDING_PASS_TABLE", "straits-air-boarding-passes")
    monkeypatch.setenv("KIOSK_SESSIONS_TABLE", "straits-air-kiosk-sessions")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")

    ddb = boto3.client("dynamodb", region_name="ap-southeast-1")
    ddb.create_table(
        TableName="straits-air-boarding-passes",
        KeySchema=[{"AttributeName": "pnr", "KeyType": "HASH"}, {"AttributeName": "passengerId", "KeyType": "RANGE"}],
        AttributeDefinitions=[{"AttributeName": "pnr", "AttributeType": "S"}, {"AttributeName": "passengerId", "AttributeType": "S"}],
        BillingMode="PAY_PER_REQUEST",
    )
    ddb.create_table(
        TableName="straits-air-kiosk-sessions",
        KeySchema=[{"AttributeName": "sessionId", "KeyType": "HASH"}],
        AttributeDefinitions=[{"AttributeName": "sessionId", "AttributeType": "S"}],
        BillingMode="PAY_PER_REQUEST",
    )
    boto3.resource("dynamodb", region_name="ap-southeast-1").Table("straits-air-kiosk-sessions").put_item(
        Item={"sessionId": "cs_1", "status": "CHECKED_IN"}
    )

    import handler

    importlib.reload(handler)
    good = {
        "messageType": "boarding-pass.requested",
        "eventId": "evt_1",
        "pnr": "K7Q2XZ",
        "passengerId": "P1",
        "passengerName": "TAN/MEI LING MS",
        "segment": {
            "flightNo": "SX318",
            "date": "2026-12-28",
            "origin": "SIN",
            "destination": "LHR",
            "departure": "2026-12-28T23:35:00+08:00",
            "gate": "B6",
            "terminal": "3",
            "cabin": "economy",
        },
        "seat": "32A",
        "sessionId": "cs_1",
    }
    bad = {"messageType": "boarding-pass.requested", "pnr": "X"}
    result = handler.handler({"Records": [_record("good", good), _record("bad", bad)]}, context=None)
    assert result["batchItemFailures"] == [{"itemIdentifier": "bad"}]
