# Public HTTPS entry point for the API. The instance accepts only requests carrying this secret header.
resource "random_password" "origin_verify" {
  length  = 48
  special = false
}

resource "aws_apigatewayv2_api" "main" {
  name          = "champsly-prod"
  protocol_type = "HTTP"
  description   = "Champsly API: HTTPS and throttling in front of the backend instance"
  # No cors_configuration: the backend answers CORS itself, and gateway CORS would override it.
}

resource "aws_apigatewayv2_integration" "backend" {
  api_id               = aws_apigatewayv2_api.main.id
  integration_type     = "HTTP_PROXY"
  integration_method   = "ANY"
  integration_uri      = "http://${aws_eip.backend.public_dns}/api/{proxy}"
  timeout_milliseconds = 29000

  # overwrite: replaces any value the client sent, so the backend can trust both headers.
  request_parameters = {
    "overwrite:header.x-origin-verify" = random_password.origin_verify.result
    "overwrite:header.x-client-ip"     = "$context.identity.sourceIp"
  }
}

# Only /api/* is public; /metrics and /health* are never routed.
resource "aws_apigatewayv2_route" "api" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "ANY /api/{proxy+}"
  target    = "integrations/${aws_apigatewayv2_integration.backend.id}"
}

resource "aws_cloudwatch_log_group" "api_access" {
  name              = "/champsly/prod/api-gateway"
  retention_in_days = 14
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true

  # HTTP APIs have no usage plans: these limits apply to the whole stage, across all clients.
  default_route_settings {
    throttling_rate_limit  = 50
    throttling_burst_limit = 100
  }

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_access.arn
    format = jsonencode({
      requestId         = "$context.requestId"
      ip                = "$context.identity.sourceIp"
      method            = "$context.httpMethod"
      path              = "$context.path"
      status            = "$context.status"
      latencyMs         = "$context.responseLatency"
      integrationStatus = "$context.integrationStatus"
      error             = "$context.error.message"
      integrationError  = "$context.integrationErrorMessage"
    })
  }
}
