data "archive_file" "boarding_pass_src" {
  type        = "zip"
  source_dir  = "${path.module}/../../../services/boarding-pass-lambda/src"
  output_path = "${path.module}/../../../.cache/boarding-pass.zip"
  excludes    = ["__pycache__", "**/__pycache__/**"]
}

resource "aws_lambda_function" "boarding_pass" {
  function_name    = local.lambda_name
  role             = aws_iam_role.lambda.arn
  runtime          = "python3.12"
  handler          = "handler.handler"
  timeout          = 30
  memory_size      = 256
  filename         = data.archive_file.boarding_pass_src.output_path
  source_code_hash = data.archive_file.boarding_pass_src.output_base64sha256
  layers           = [var.otel_python_layer_arn]

  environment {
    variables = {
      BOARDING_PASS_TABLE         = aws_dynamodb_table.boarding_passes.name
      KIOSK_SESSIONS_TABLE        = aws_dynamodb_table.kiosk_sessions.name
      OTEL_SERVICE_NAME           = "boarding-pass-lambda"
      LAMBDA_FUNCTION_NAME        = local.lambda_name
      AWS_LAMBDA_EXEC_WRAPPER     = "/opt/otel-instrument"
      OTEL_EXPORTER_OTLP_ENDPOINT = "http://${aws_instance.k3s.private_ip}:30318"
      OTEL_EXPORTER_OTLP_PROTOCOL = "http/protobuf"
      OTEL_PROPAGATORS            = "tracecontext,baggage"
      CHAOS_SCENARIO              = ""
      CHAOS_COLD_START_NONCE      = "0"
      DEPLOYMENT_ENVIRONMENT      = "non-prod"
      OTEL_RESOURCE_ATTRIBUTES    = "service.version=1.0.3,deployment.environment=non-prod,team=airport-ops,business.unit=customer-services,service.namespace=straits-air"
    }
  }

  vpc_config {
    subnet_ids         = [aws_subnet.public_a.id]
    security_group_ids = [aws_security_group.lambda.id]
  }

  lifecycle {
    ignore_changes = [environment, reserved_concurrent_executions]
  }
}

resource "aws_cloudwatch_log_group" "boarding_pass" {
  name              = "/aws/lambda/${aws_lambda_function.boarding_pass.function_name}"
  retention_in_days = 7
}

resource "aws_lambda_event_source_mapping" "boarding_pass" {
  event_source_arn        = aws_sqs_queue.boarding_pass.arn
  function_name           = aws_lambda_function.boarding_pass.arn
  batch_size              = 5
  function_response_types = ["ReportBatchItemFailures"]
  depends_on              = [aws_iam_role_policy.lambda_inline]
}
