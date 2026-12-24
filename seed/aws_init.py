from __future__ import annotations

import json
import os
import time
from typing import Any

import boto3
from botocore.exceptions import ClientError


def _session():
    kwargs: dict[str, Any] = {"region_name": os.getenv("AWS_REGION", "ap-southeast-1")}
    endpoint = os.getenv("AWS_ENDPOINT_URL", "").strip()
    if endpoint:
        kwargs["endpoint_url"] = endpoint
    return boto3.session.Session(), kwargs


def _wait_for_aws(timeout_seconds: int = 120) -> None:
    session, kwargs = _session()
    sqs = session.client("sqs", **kwargs)
    deadline = time.time() + timeout_seconds
    while True:
        try:
            sqs.list_queues(MaxResults=1)
            return
        except Exception:
            if time.time() >= deadline:
                raise
            time.sleep(2)


def ensure_aws_resources() -> dict[str, str]:
    _wait_for_aws()
    session, kwargs = _session()
    sns = session.client("sns", **kwargs)
    sqs = session.client("sqs", **kwargs)
    dynamodb = session.client("dynamodb", **kwargs)

    topic_name = os.getenv("SNS_TOPIC_NAME", "straits-air-checkin-events")
    queue_name = os.getenv("BOARDING_PASS_QUEUE_NAME", "straits-air-boarding-pass")
    dlq_name = f"{queue_name}-dlq"
    boarding_table = os.getenv("BOARDING_PASS_TABLE", "straits-air-boarding-passes")
    sessions_table = os.getenv("KIOSK_SESSIONS_TABLE", "straits-air-kiosk-sessions")

    topic_arn = sns.create_topic(Name=topic_name)["TopicArn"]
    dlq_url = sqs.create_queue(QueueName=dlq_name)["QueueUrl"]
    dlq_arn = sqs.get_queue_attributes(QueueUrl=dlq_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]
    queue_url = sqs.create_queue(
        QueueName=queue_name,
        Attributes={
            "VisibilityTimeout": "30",
            "RedrivePolicy": json.dumps({"deadLetterTargetArn": dlq_arn, "maxReceiveCount": "3"}),
        },
    )["QueueUrl"]
    queue_arn = sqs.get_queue_attributes(QueueUrl=queue_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]

    policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Sid": "AllowSnsPublish",
                "Effect": "Allow",
                "Principal": {"AWS": "*"},
                "Action": "sqs:SendMessage",
                "Resource": queue_arn,
                "Condition": {"ArnEquals": {"aws:SourceArn": topic_arn}},
            }
        ],
    }
    sqs.set_queue_attributes(QueueUrl=queue_url, Attributes={"Policy": json.dumps(policy)})
    sns.subscribe(TopicArn=topic_arn, Protocol="sqs", Endpoint=queue_arn, Attributes={"RawMessageDelivery": "true"})

    _ensure_table(
        dynamodb,
        boarding_table,
        [{"AttributeName": "pnr", "KeyType": "HASH"}, {"AttributeName": "passengerId", "KeyType": "RANGE"}],
        [{"AttributeName": "pnr", "AttributeType": "S"}, {"AttributeName": "passengerId", "AttributeType": "S"}],
    )
    _ensure_table(
        dynamodb,
        sessions_table,
        [{"AttributeName": "sessionId", "KeyType": "HASH"}],
        [{"AttributeName": "sessionId", "AttributeType": "S"}],
    )
    dynamodb.update_time_to_live(TableName=boarding_table, TimeToLiveSpecification={"Enabled": True, "AttributeName": "expiresAt"})
    dynamodb.update_time_to_live(TableName=sessions_table, TimeToLiveSpecification={"Enabled": True, "AttributeName": "expiresAt"})

    return {"topicArn": topic_arn, "queueUrl": queue_url, "dlqUrl": dlq_url}


def _ensure_table(dynamodb, table_name: str, key_schema, attr_defs) -> None:
    try:
        dynamodb.describe_table(TableName=table_name)
        return
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") != "ResourceNotFoundException":
            raise
    dynamodb.create_table(
        TableName=table_name,
        KeySchema=key_schema,
        AttributeDefinitions=attr_defs,
        BillingMode="PAY_PER_REQUEST",
    )
    dynamodb.get_waiter("table_exists").wait(TableName=table_name)

