data "aws_ssm_parameter" "al2023_x86_64_ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

resource "aws_instance" "k3s" {
  ami                    = data.aws_ssm_parameter.al2023_x86_64_ami.value
  instance_type          = var.k3s_instance_type
  subnet_id              = aws_subnet.public_a.id
  vpc_security_group_ids = [aws_security_group.k3s.id]
  iam_instance_profile   = aws_iam_instance_profile.k3s.name
  key_name               = null

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 60
  }

  user_data = templatefile("${path.module}/../../vm/k3s-user-data.sh.tftpl", {
    k3s_version    = var.k3s_version
    tls_san        = aws_eip.k3s.public_ip
    ecr_registry   = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com"
    region         = var.region
    namespace_list = "web core ai data observability"
  })
}

resource "aws_eip" "k3s" {
  domain = "vpc"
}

resource "aws_eip_association" "k3s" {
  instance_id   = aws_instance.k3s.id
  allocation_id = aws_eip.k3s.id
}
