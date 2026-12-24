variable "region" {
  type        = string
  description = "AWS region"
  default     = "ap-southeast-1"
}

variable "allowed_cidrs" {
  type        = list(string)
  description = "Allowed CIDRs for inbound web/API/k3s traffic"
}

variable "name_prefix" {
  type        = string
  default     = "straits-air"
  description = "Name prefix for resources"
}

variable "k3s_instance_type" {
  type    = string
  default = "m6i.xlarge"
}

variable "vm_instance_type" {
  type    = string
  default = "t4g.small"
}

variable "k3s_version" {
  type    = string
  default = "v1.37.4+k3s1"
}

variable "otel_python_layer_arn" {
  type        = string
  description = "OTel Lambda layer ARN. Verify latest for ap-southeast-1."
  default     = "arn:aws:lambda:ap-southeast-1:184161586896:layer:opentelemetry-python-0_23_0:1"
}

variable "enable_office_hours_schedule" {
  type        = bool
  default     = false
  description = "Enable EventBridge scheduler stop/start"
}

variable "image_tag" {
  type    = string
  default = "latest"
}
