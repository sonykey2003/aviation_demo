resource "aws_iam_role" "scheduler" {
  count = var.enable_office_hours_schedule ? 1 : 0
  name  = "${var.name_prefix}-scheduler-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Service = "scheduler.amazonaws.com"
      }
      Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "scheduler" {
  count = var.enable_office_hours_schedule ? 1 : 0
  name  = "${var.name_prefix}-scheduler-policy"
  role  = aws_iam_role.scheduler[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = ["ec2:StartInstances", "ec2:StopInstances"]
        Resource = [
          aws_instance.k3s.arn,
          aws_instance.legacy_vm.arn,
        ]
      }
    ]
  })
}

resource "aws_scheduler_schedule" "start_instances" {
  count                        = var.enable_office_hours_schedule ? 1 : 0
  name                         = "${var.name_prefix}-start-weekday"
  group_name                   = "default"
  schedule_expression          = "cron(0 8 ? * MON-FRI *)"
  schedule_expression_timezone = "Asia/Singapore"
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:startInstances"
    role_arn = aws_iam_role.scheduler[0].arn
    input = jsonencode({
      InstanceIds = [aws_instance.k3s.id, aws_instance.legacy_vm.id]
    })
  }
}

resource "aws_scheduler_schedule" "stop_instances" {
  count                        = var.enable_office_hours_schedule ? 1 : 0
  name                         = "${var.name_prefix}-stop-weekday"
  group_name                   = "default"
  schedule_expression          = "cron(0 20 ? * MON-FRI *)"
  schedule_expression_timezone = "Asia/Singapore"
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"
    role_arn = aws_iam_role.scheduler[0].arn
    input = jsonencode({
      InstanceIds = [aws_instance.k3s.id, aws_instance.legacy_vm.id]
    })
  }
}
