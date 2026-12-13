data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "backend" {
  name               = "champsly-prod-backend"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

# Session Manager (a shell without SSH, as a fallback) and Run Command.
resource "aws_iam_role_policy_attachment" "backend_ssm_core" {
  role       = aws_iam_role.backend.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

locals {
  backend_parameters_path = "/champsly/prod/backend"
  parameter_arn_prefix    = "arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter"
}

# Reads only this app's parameters. SecureStrings use the AWS-managed aws/ssm key, which needs no KMS grant.
data "aws_iam_policy_document" "backend_parameters" {
  statement {
    actions = ["ssm:GetParametersByPath", "ssm:GetParameters", "ssm:GetParameter"]
    resources = [
      "${local.parameter_arn_prefix}${local.backend_parameters_path}",
      "${local.parameter_arn_prefix}${local.backend_parameters_path}/*",
    ]
  }
}

resource "aws_iam_role_policy" "backend_parameters" {
  name   = "read-champsly-prod-backend-parameters"
  role   = aws_iam_role.backend.id
  policy = data.aws_iam_policy_document.backend_parameters.json
}

resource "aws_iam_instance_profile" "backend" {
  name = "champsly-prod-backend"
  role = aws_iam_role.backend.name
}
