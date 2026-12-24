resource "aws_security_group" "k3s" {
  name        = "${var.name_prefix}-k3s-sg"
  description = "k3s node security group"
  vpc_id      = aws_vpc.main.id

  dynamic "ingress" {
    for_each = var.allowed_cidrs
    content {
      from_port   = 80
      to_port     = 80
      protocol    = "tcp"
      cidr_blocks = [ingress.value]
    }
  }

  dynamic "ingress" {
    for_each = var.allowed_cidrs
    content {
      from_port   = 443
      to_port     = 443
      protocol    = "tcp"
      cidr_blocks = [ingress.value]
    }
  }

  dynamic "ingress" {
    for_each = var.allowed_cidrs
    content {
      from_port   = 6443
      to_port     = 6443
      protocol    = "tcp"
      cidr_blocks = [ingress.value]
    }
  }

  ingress {
    from_port       = 30306
    to_port         = 30306
    protocol        = "tcp"
    security_groups = [aws_security_group.vm.id]
  }

  ingress {
    from_port       = 30090
    to_port         = 30090
    protocol        = "tcp"
    security_groups = [aws_security_group.vm.id]
  }

  ingress {
    from_port       = 30317
    to_port         = 30318
    protocol        = "tcp"
    security_groups = [aws_security_group.vm.id, aws_security_group.lambda.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "vm" {
  name        = "${var.name_prefix}-vm-sg"
  description = "legacy fares vm SG"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port   = 8085
    to_port     = 8085
    protocol    = "tcp"
    cidr_blocks = [local.vpc_cidr]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "lambda" {
  name        = "${var.name_prefix}-lambda-sg"
  description = "boarding-pass lambda SG"
  vpc_id      = aws_vpc.main.id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
