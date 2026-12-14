# The backend's production env file, stored in Parameter Store and rendered on the instance by deploy/render-env.sh.
# SENTRY_DSN is added by hand once a Sentry project exists (Sentry stays off without it):
#   aws ssm put-parameter --type SecureString --name /champsly/prod/backend/SENTRY_DSN --value <dsn>

resource "random_password" "jwt_access_secret" {
  length  = 64
  special = false
}

locals {
  frontend_origin = "https://${var.domain_name}"

  backend_settings = {
    PORT                                 = "4001"
    DB_DIALECT                           = "postgres"
    DB_HOST                              = aws_db_instance.main.address
    DB_PORT                              = tostring(aws_db_instance.main.port)
    DB_DATABASE                          = aws_db_instance.main.db_name
    DB_USERNAME                          = aws_db_instance.main.username
    DB_SSL                               = "true"
    DB_SSL_CA_PATH                       = "/etc/ssl/rds/global-bundle.pem"
    CORS_ORIGIN                          = local.frontend_origin
    PUBLIC_URL                           = local.frontend_origin
    PASSWORD_HASH_COST                   = "12"
    ACCESS_TOKEN_TTL_SECONDS             = "900"
    REFRESH_TOKEN_TTL_SECONDS            = "2592000"
    EMAIL_VERIFICATION_TOKEN_TTL_SECONDS = "86400"
    KAFKA_CLIENT_ID                      = "champsly-backend"
    OTEL_SERVICE_NAME                    = "champsly-backend"
    LOG_LEVEL                            = "info"
  }

  backend_secrets = {
    DB_PASSWORD          = random_password.db_master.result
    JWT_ACCESS_SECRET    = random_password.jwt_access_secret.result
    ORIGIN_VERIFY_SECRET = random_password.origin_verify.result
  }
}

resource "aws_ssm_parameter" "backend_setting" {
  for_each = local.backend_settings

  name  = "${local.backend_parameters_path}/${each.key}"
  type  = "String"
  value = each.value
}

# Encrypted at rest with the AWS-managed aws/ssm KMS key.
resource "aws_ssm_parameter" "backend_secret" {
  for_each = nonsensitive(toset(keys(local.backend_secrets)))

  name  = "${local.backend_parameters_path}/${each.key}"
  type  = "SecureString"
  value = local.backend_secrets[each.key]
}
