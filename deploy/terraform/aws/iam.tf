data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "k3s" {
  name               = "${var.name_prefix}-k3s-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role" "vm" {
  name               = "${var.name_prefix}-vm-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role" "lambda" {
  name               = "${var.name_prefix}-lambda-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
}

resource "aws_iam_instance_profile" "k3s" {
  name = "${var.name_prefix}-k3s-profile"
  role = aws_iam_role.k3s.name
}

resource "aws_iam_instance_profile" "vm" {
  name = "${var.name_prefix}-vm-profile"
  role = aws_iam_role.vm.name
}

resource "aws_iam_role_policy_attachment" "k3s_ssm" {
  role       = aws_iam_role.k3s.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy_attachment" "vm_ssm" {
  role       = aws_iam_role.vm.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy_attachment" "lambda_vpc" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

data "aws_iam_policy_document" "k3s_inline" {
  statement {
    actions   = ["ecr:GetAuthorizationToken", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
    resources = ["*"]
  }

  statement {
    actions = [
      "sqs:*",
      "sns:*",
    ]
    resources = [aws_sns_topic.checkin_events.arn, aws_sqs_queue.boarding_pass.arn, aws_sqs_queue.boarding_pass_dlq.arn]
  }

  statement {
    actions = ["dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan", "dynamodb:BatchWriteItem", "dynamodb:DescribeTable"]
    resources = [
      aws_dynamodb_table.boarding_passes.arn,
      aws_dynamodb_table.kiosk_sessions.arn,
    ]
  }

  statement {
    actions   = ["lambda:Get*", "lambda:PutFunctionConcurrency", "lambda:DeleteFunctionConcurrency", "lambda:UpdateFunctionConfiguration"]
    resources = [aws_lambda_function.boarding_pass.arn]
  }

  statement {
    actions   = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"]
    resources = ["*"]
  }

  statement {
    actions = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = [
      "${aws_ssm_parameter.mssql_password.arn}",
      "${aws_ssm_parameter.mysql_root_password.arn}",
      "${aws_ssm_parameter.loyalty_db_password.arn}",
      "${aws_ssm_parameter.fares_db_password.arn}",
      "${aws_ssm_parameter.auth_token_secret.arn}",
      "${aws_ssm_parameter.internal_admin_token.arn}",
      "${aws_ssm_parameter.chaos_pin.arn}",
      "${aws_ssm_parameter.litellm_master_key.arn}",
    ]
  }
}

resource "aws_iam_role_policy" "k3s_inline" {
  name   = "${var.name_prefix}-k3s-inline"
  role   = aws_iam_role.k3s.id
  policy = data.aws_iam_policy_document.k3s_inline.json
}

data "aws_iam_policy_document" "vm_inline" {
  statement {
    actions   = ["s3:GetObject", "s3:ListBucket"]
    resources = [aws_s3_bucket.artifacts.arn, "${aws_s3_bucket.artifacts.arn}/*"]
  }

  statement {
    actions = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = [
      aws_ssm_parameter.fares_db_password.arn,
      aws_ssm_parameter.internal_admin_token.arn,
    ]
  }
}

resource "aws_iam_role_policy" "vm_inline" {
  name   = "${var.name_prefix}-vm-inline"
  role   = aws_iam_role.vm.id
  policy = data.aws_iam_policy_document.vm_inline.json
}

data "aws_iam_policy_document" "lambda_inline" {
  statement {
    actions = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"]
    resources = [
      aws_sqs_queue.boarding_pass.arn,
    ]
  }

  statement {
    actions = ["dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:GetItem"]
    resources = [
      aws_dynamodb_table.boarding_passes.arn,
      aws_dynamodb_table.kiosk_sessions.arn,
    ]
  }
}

resource "aws_iam_role_policy" "lambda_inline" {
  name   = "${var.name_prefix}-lambda-inline"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda_inline.json
}
