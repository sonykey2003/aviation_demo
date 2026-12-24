resource "aws_sns_topic" "checkin_events" {
  name = local.topic_name
}

resource "aws_sqs_queue" "boarding_pass_dlq" {
  name = local.queue_dlq_name
}

resource "aws_sqs_queue" "boarding_pass" {
  name                       = local.queue_name
  visibility_timeout_seconds = 30
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.boarding_pass_dlq.arn
    maxReceiveCount     = 3
  })
}

data "aws_iam_policy_document" "queue_policy" {
  statement {
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["sns.amazonaws.com"]
    }
    actions   = ["sqs:SendMessage"]
    resources = [aws_sqs_queue.boarding_pass.arn]
    condition {
      test     = "ArnEquals"
      variable = "aws:SourceArn"
      values   = [aws_sns_topic.checkin_events.arn]
    }
  }
}

resource "aws_sqs_queue_policy" "boarding_pass" {
  queue_url = aws_sqs_queue.boarding_pass.id
  policy    = data.aws_iam_policy_document.queue_policy.json
}

resource "aws_sns_topic_subscription" "boarding_pass" {
  topic_arn            = aws_sns_topic.checkin_events.arn
  protocol             = "sqs"
  endpoint             = aws_sqs_queue.boarding_pass.arn
  raw_message_delivery = true
}
