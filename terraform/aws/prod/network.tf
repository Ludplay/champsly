data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  # The instance and the first database subnet share an AZ, so app-to-DB traffic never pays cross-AZ rates.
  primary_az   = data.aws_availability_zones.available.names[0]
  secondary_az = data.aws_availability_zones.available.names[1]
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = "champsly-prod" }
}

# Strips every rule from the VPC's default security group, so nothing can rely on it by accident.
resource "aws_default_security_group" "default" {
  vpc_id = aws_vpc.main.id
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "champsly-prod" }
}

resource "aws_subnet" "public" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, 1) # 10.0.1.0/24
  availability_zone = local.primary_az

  # The instance gets an Elastic IP instead, so its address survives stop/start.
  map_public_ip_on_launch = false

  tags = { Name = "champsly-prod-public-a" }
}

# Database only, with no route to the internet. A DB subnet group needs two AZs even for a single-AZ instance.
resource "aws_subnet" "private" {
  for_each = {
    a = { az = local.primary_az, netnum = 11 }   # 10.0.11.0/24
    b = { az = local.secondary_az, netnum = 12 } # 10.0.12.0/24
  }

  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, each.value.netnum)
  availability_zone = each.value.az

  tags = { Name = "champsly-prod-private-${each.key}" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = { Name = "champsly-prod-public" }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# Only the implicit local route: private subnets reach the rest of the VPC and nothing else.
resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "champsly-prod-private" }
}

resource "aws_route_table_association" "private" {
  for_each = aws_subnet.private

  subnet_id      = each.value.id
  route_table_id = aws_route_table.private.id
}

resource "aws_security_group" "backend" {
  name        = "champsly-prod-backend"
  description = "Backend EC2: HTTP from API Gateway, SSH from the admin IP range, all egress"
  vpc_id      = aws_vpc.main.id

  tags = { Name = "champsly-prod-backend" }
}

# Open to everyone because API Gateway has no fixed IPs; the backend rejects requests without the gateway's secret header.
resource "aws_vpc_security_group_ingress_rule" "backend_http" {
  security_group_id = aws_security_group.backend.id
  description       = "HTTP from API Gateway"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_ingress_rule" "backend_ssh" {
  security_group_id = aws_security_group.backend.id
  description       = "SSH from the admin IP range"
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
  cidr_ipv4         = var.ssh_allowed_cidr
}

# GitHub, Docker Hub, npm, SSM and Parameter Store.
resource "aws_vpc_security_group_egress_rule" "backend_all" {
  security_group_id = aws_security_group.backend.id
  description       = "All outbound traffic"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_security_group" "database" {
  name        = "champsly-prod-database"
  description = "RDS: Postgres from the backend security group only"
  vpc_id      = aws_vpc.main.id

  tags = { Name = "champsly-prod-database" }
}

resource "aws_vpc_security_group_ingress_rule" "database_from_backend" {
  security_group_id            = aws_security_group.database.id
  description                  = "Postgres from the backend instance"
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  referenced_security_group_id = aws_security_group.backend.id
}
