data "aws_ssm_parameter" "al2023_arm64_ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_instance" "legacy_vm" {
  ami                    = data.aws_ssm_parameter.al2023_arm64_ami.value
  instance_type          = var.vm_instance_type
  subnet_id              = aws_subnet.public_b.id
  vpc_security_group_ids = [aws_security_group.vm.id]
  iam_instance_profile   = aws_iam_instance_profile.vm.name

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
  }

  user_data = templatefile("${path.module}/../../vm/legacy-fares-user-data.sh.tftpl", {
    artifacts_bucket = aws_s3_bucket.artifacts.bucket
    region           = var.region
    k3s_private_ip   = aws_instance.k3s.private_ip
    agent_vm_config  = file("${path.module}/../../otel/agent-vm.yaml")
  })
}
