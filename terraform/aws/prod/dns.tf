# Created by Route53 when the domain was registered; only read here, so a destroy never deletes it.
data "aws_route53_zone" "main" {
  name         = var.domain_name
  private_zone = false
}

locals {
  www_domain = "www.${var.domain_name}"
  api_domain = "api.${var.domain_name}"
}

# One certificate for all three names. CloudFront only accepts certificates from us-east-1, this stack's region.
resource "aws_acm_certificate" "main" {
  domain_name               = var.domain_name
  subject_alternative_names = [local.www_domain, local.api_domain]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# ACM renews the certificate on its own as long as these records stay in the zone.
resource "aws_route53_record" "certificate_validation" {
  for_each = {
    for option in aws_acm_certificate.main.domain_validation_options : option.domain_name => {
      name   = option.resource_record_name
      type   = option.resource_record_type
      record = option.resource_record_value
    }
  }

  zone_id         = data.aws_route53_zone.main.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "main" {
  certificate_arn         = aws_acm_certificate.main.arn
  validation_record_fqdns = [for record in aws_route53_record.certificate_validation : record.fqdn]
}

# --- API: api.champsly.com → API Gateway ---

resource "aws_apigatewayv2_domain_name" "api" {
  domain_name = local.api_domain

  domain_name_configuration {
    certificate_arn = aws_acm_certificate_validation.main.certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }
}

resource "aws_apigatewayv2_api_mapping" "api" {
  api_id      = aws_apigatewayv2_api.main.id
  domain_name = aws_apigatewayv2_domain_name.api.id
  stage       = aws_apigatewayv2_stage.default.id
}

resource "aws_route53_record" "api" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = local.api_domain
  type    = "A"

  alias {
    name                   = aws_apigatewayv2_domain_name.api.domain_name_configuration[0].target_domain_name
    zone_id                = aws_apigatewayv2_domain_name.api.domain_name_configuration[0].hosted_zone_id
    evaluate_target_health = false
  }
}

# --- Frontend: champsly.com and www → CloudFront ---

locals {
  frontend_alias_records = {
    for pair in setproduct([var.domain_name, local.www_domain], ["A", "AAAA"]) : "${pair[0]}-${pair[1]}" => {
      name = pair[0]
      type = pair[1]
    }
  }
}

resource "aws_route53_record" "frontend" {
  for_each = local.frontend_alias_records

  zone_id = data.aws_route53_zone.main.zone_id
  name    = each.value.name
  type    = each.value.type

  alias {
    name                   = aws_cloudfront_distribution.frontend.domain_name
    zone_id                = aws_cloudfront_distribution.frontend.hosted_zone_id
    evaluate_target_health = false
  }
}

# www → apex, so the page's origin always matches the API's single allowed CORS origin.
resource "aws_cloudfront_function" "redirect_www" {
  name    = "champsly-prod-redirect-www"
  comment = "301 from www to the apex domain"
  runtime = "cloudfront-js-2.0"
  publish = true
  code = templatefile("${path.module}/redirect-www.js.tftpl", {
    www_domain  = local.www_domain
    apex_domain = var.domain_name
  })
}
