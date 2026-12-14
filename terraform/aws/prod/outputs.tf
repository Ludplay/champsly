output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_id" {
  value = aws_subnet.public.id
}

output "private_subnet_ids" {
  value = [for subnet in aws_subnet.private : subnet.id]
}

output "backend_security_group_id" {
  value = aws_security_group.backend.id
}

output "database_security_group_id" {
  value = aws_security_group.database.id
}

output "backend_instance_id" {
  value = aws_instance.backend.id
}

output "backend_public_ip" {
  value = aws_eip.backend.public_ip
}

output "backend_public_dns" {
  value = aws_eip.backend.public_dns
}

output "ssh_command" {
  value = "ssh -i ~/.ssh/champsly-prod ec2-user@${aws_eip.backend.public_ip}"
}

output "database_endpoint" {
  value = aws_db_instance.main.address
}

output "api_endpoint" {
  value = aws_apigatewayv2_api.main.api_endpoint
}

output "api_base_url" {
  value = "https://${local.api_domain}/api/v1"
}

output "frontend_bucket_name" {
  value = aws_s3_bucket.frontend.bucket
}

output "frontend_distribution_id" {
  value = aws_cloudfront_distribution.frontend.id
}

output "frontend_url" {
  value = "https://${var.domain_name}"
}

output "frontend_cloudfront_url" {
  value = "https://${aws_cloudfront_distribution.frontend.domain_name}"
}
