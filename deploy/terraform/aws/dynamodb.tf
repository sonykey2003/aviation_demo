resource "aws_dynamodb_table" "boarding_passes" {
  name         = "straits-air-boarding-passes"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pnr"
  range_key    = "passengerId"

  attribute {
    name = "pnr"
    type = "S"
  }

  attribute {
    name = "passengerId"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
}

resource "aws_dynamodb_table" "kiosk_sessions" {
  name         = "straits-air-kiosk-sessions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "sessionId"

  attribute {
    name = "sessionId"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
}
