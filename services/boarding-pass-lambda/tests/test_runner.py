from runner.local_runner import _to_lambda_event


def test_event_conversion_shape():
    messages = [
        {
            "MessageId": "mid1",
            "ReceiptHandle": "rh",
            "Body": "{}",
            "Attributes": {"ApproximateReceiveCount": "1"},
            "MessageAttributes": {
                "traceparent": {"StringValue": "00-abc-abc-01", "DataType": "String"},
            },
        }
    ]
    event = _to_lambda_event(messages, "arn:aws:sqs:ap-southeast-1:123:q", "ap-southeast-1")
    record = event["Records"][0]
    assert record["eventSource"] == "aws:sqs"
    assert record["messageAttributes"]["traceparent"]["stringValue"] == "00-abc-abc-01"
