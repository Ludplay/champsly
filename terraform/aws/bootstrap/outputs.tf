output "state_bucket_name" {
  description = "Bucket name for every other stack's backend \"s3\" block."
  value       = aws_s3_bucket.terraform_state.bucket
}

output "state_bucket_region" {
  description = "Region for every other stack's backend \"s3\" block."
  value       = var.region
}
