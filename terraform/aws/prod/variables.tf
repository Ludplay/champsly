variable "region" {
  type    = string
  default = "us-east-1"
}

variable "domain_name" {
  description = "Apex domain; its Route53 hosted zone already exists."
  type        = string
  default     = "champsly.com"
}

variable "instance_type" {
  type    = string
  default = "t4g.small"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "repo_url" {
  description = "Public repository the instance clones on first boot."
  type        = string
  default     = "https://github.com/Ludplay/champsly.git"
}

variable "ssh_public_key_path" {
  description = "Public half of the SSH key used to log in as ec2-user."
  type        = string
  default     = "~/.ssh/champsly-prod.pub"
}

variable "vpc_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "ssh_allowed_cidr" {
  description = "The only IPv4 range allowed to SSH into the backend instance, e.g. \"203.0.113.0/24\"."
  type        = string

  # At most a /24, given as its network address (203.0.113.0/24, not 203.0.113.10/24).
  validation {
    condition = (
      can(cidrhost(var.ssh_allowed_cidr, 0))
      && try(cidrhost(var.ssh_allowed_cidr, 0) == split("/", var.ssh_allowed_cidr)[0], false)
      && try(tonumber(split("/", var.ssh_allowed_cidr)[1]) >= 24, false)
    )
    error_message = "ssh_allowed_cidr must be an IPv4 network address with a prefix of /24 or longer, e.g. 203.0.113.0/24."
  }
}
