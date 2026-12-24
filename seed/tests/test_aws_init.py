from __future__ import annotations

import os

import boto3
from moto import mock_aws

from seed.aws_init import ensure_aws_resources


@mock_aws
def test_aws_init_idempotent() -> None:
    os.environ["AWS_REGION"] = "ap-southeast-1"
    os.environ["SNS_TOPIC_NAME"] = "straits-air-checkin-events"
    os.environ["BOARDING_PASS_QUEUE_NAME"] = "straits-air-boarding-pass"
    os.environ["BOARDING_PASS_TABLE"] = "straits-air-boarding-passes"
    os.environ["KIOSK_SESSIONS_TABLE"] = "straits-air-kiosk-sessions"

    r1 = ensure_aws_resources()
    r2 = ensure_aws_resources()

    assert r1["topicArn"] == r2["topicArn"]
    assert r1["queueUrl"] == r2["queueUrl"]

    sqs = boto3.client("sqs", region_name="ap-southeast-1")
    attrs = sqs.get_queue_attributes(QueueUrl=r1["queueUrl"], AttributeNames=["RedrivePolicy"])
    assert "deadLetterTargetArn" in attrs["Attributes"]["RedrivePolicy"]

    dynamodb = boto3.client("dynamodb", region_name="ap-southeast-1")
    table_names = set(dynamodb.list_tables()["TableNames"])
    assert "straits-air-boarding-passes" in table_names
    assert "straits-air-kiosk-sessions" in table_names

