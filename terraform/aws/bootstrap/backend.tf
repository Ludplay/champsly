# This stack created the bucket with local state first, then moved its own state here
# (terraform init -migrate-state). Backend blocks can't use variables, so the values are literal.
# Every other stack copies this block with its own key, e.g. "app/terraform.tfstate".
terraform {
  backend "s3" {
    bucket       = "champsly-terraform-state-2f8156ac"
    key          = "bootstrap/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
