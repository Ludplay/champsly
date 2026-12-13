terraform {
  backend "s3" {
    bucket       = "champsly-terraform-state-2f8156ac"
    key          = "prod/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
