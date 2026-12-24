provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = "straits-air"
      Environment = "non-prod"
      ManagedBy   = "terraform"
    }
  }
}
