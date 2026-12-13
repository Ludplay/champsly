variable "region" {
  description = "AWS region for the state bucket; every Champsly stack keeps its state here."
  type        = string
  default     = "us-east-1"
}
