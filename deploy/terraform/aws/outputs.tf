output "k3s_public_ip" {
  value = aws_eip.k3s.public_ip
}

output "web_url" {
  value = "https://${aws_eip.k3s.public_ip}"
}

output "k3s_private_ip" {
  value = aws_instance.k3s.private_ip
}

output "k3s_instance_id" {
  value = aws_instance.k3s.id
}

output "vm_instance_id" {
  value = aws_instance.legacy_vm.id
}

output "vm_private_ip" {
  value = aws_instance.legacy_vm.private_ip
}

output "ecr_registry" {
  value = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

output "lambda_name" {
  value = aws_lambda_function.boarding_pass.function_name
}

output "sns_topic_arn" {
  value = aws_sns_topic.checkin_events.arn
}

output "queue_url" {
  value = aws_sqs_queue.boarding_pass.id
}

output "boarding_pass_table" {
  value = aws_dynamodb_table.boarding_passes.name
}

output "kiosk_sessions_table" {
  value = aws_dynamodb_table.kiosk_sessions.name
}

output "artifacts_bucket" {
  value = aws_s3_bucket.artifacts.bucket
}

output "chaos_pin" {
  value     = random_integer.chaos_pin.result
  sensitive = true
}
