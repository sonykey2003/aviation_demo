locals {
  vpc_cidr              = "10.60.0.0/16"
  subnet_a_cidr         = "10.60.1.0/24"
  subnet_b_cidr         = "10.60.2.0/24"
  queue_name            = "${var.name_prefix}-boarding-pass"
  queue_dlq_name        = "${var.name_prefix}-boarding-pass-dlq"
  topic_name            = "${var.name_prefix}-checkin-events"
  lambda_name           = "${var.name_prefix}-boarding-pass"
  artifacts_bucket_name = "${var.name_prefix}-artifacts-${data.aws_caller_identity.current.account_id}-${var.region}"
  ecr_images = [
    "web",
    "gateway",
    "booking-svc",
    "legacy-fares",
    "loyalty-svc",
    "chaos-control",
    "checkin-svc",
    "notify-worker",
    "boarding-pass-runner",
    "assistant-svc",
    "mock-llm",
    "litellm",
    "seed",
  ]
}

data "aws_caller_identity" "current" {}
