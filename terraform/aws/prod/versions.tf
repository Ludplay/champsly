terraform {
  required_version = ">= 1.11"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

# Credentials come from the environment (AWS_PROFILE=champsly locally), never from this file.
provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = "champsly"
      Environment = "prod"
      ManagedBy   = "terraform"
      Stack       = "prod"
    }
  }
}
