# Latest Amazon Linux 2023 for ARM, published by AWS as a public SSM parameter.
data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_key_pair" "admin" {
  key_name   = "champsly-prod"
  public_key = file(pathexpand(var.ssh_public_key_path))
}

resource "aws_instance" "backend" {
  ami                    = data.aws_ssm_parameter.al2023_arm64.value
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.backend.id]
  iam_instance_profile   = aws_iam_instance_profile.backend.name
  key_name               = aws_key_pair.admin.key_name

  # Throttles when CPU credits run out instead of billing for the extra ("unlimited").
  credit_specification {
    cpu_credits = "standard"
  }

  # IMDSv2 only. Hop limit 2 lets containers, one network hop further away, reach the metadata service.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 20
    encrypted             = true
    delete_on_termination = true
  }

  user_data = templatefile("${path.module}/first-boot-setup.sh.tftpl", {
    region   = var.region
    repo_url = var.repo_url
  })

  # A new AMI release or a user-data edit would otherwise replace the instance and wipe Kafka's data.
  lifecycle {
    ignore_changes = [ami, user_data]
  }

  # First boot renders the env file from Parameter Store, so every value must exist before the instance starts.
  depends_on = [
    aws_ssm_parameter.backend_setting,
    aws_ssm_parameter.backend_secret,
  ]

  tags = { Name = "champsly-prod-backend" }
}

resource "aws_eip" "backend" {
  domain   = "vpc"
  instance = aws_instance.backend.id

  tags = { Name = "champsly-prod-backend" }

  depends_on = [aws_internet_gateway.main]
}
