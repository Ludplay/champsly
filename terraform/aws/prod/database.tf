resource "aws_db_subnet_group" "main" {
  name       = "champsly-prod"
  subnet_ids = [for subnet in aws_subnet.private : subnet.id]
}

# No '/', '@', '"' or spaces (RDS rejects them), and no '$', '#' or quotes, which env files treat specially.
resource "random_password" "db_master" {
  length           = 32
  special          = true
  override_special = "!*()-_=+[]{}<>:?"
}

resource "aws_db_instance" "main" {
  identifier     = "champsly-prod"
  engine         = "postgres"
  engine_version = "15" # major only: AWS applies minor upgrades in the maintenance window
  instance_class = var.db_instance_class

  allocated_storage     = 20
  max_allocated_storage = 0 # no storage autoscaling: growth should be a decision, not a surprise bill
  storage_type          = "gp3"
  storage_encrypted     = true

  db_name  = "champsly"
  username = "champsly_admin"
  password = random_password.db_master.result

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.database.id]
  publicly_accessible    = false
  multi_az               = false
  availability_zone      = local.primary_az

  ca_cert_identifier = "rds-ca-rsa2048-g1"

  backup_retention_period    = 7
  backup_window              = "06:00-06:30" # UTC, 03:00 in Brasília
  maintenance_window         = "sun:06:30-sun:07:30"
  auto_minor_version_upgrade = true
  copy_tags_to_snapshot      = true

  performance_insights_enabled = false
  monitoring_interval          = 0

  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "champsly-prod-final"
  apply_immediately         = false

  tags = { Name = "champsly-prod" }
}
