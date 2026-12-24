resource "random_password" "mssql" {
  length  = 20
  special = true
}

resource "random_password" "mysql_root" {
  length  = 20
  special = true
}

resource "random_password" "loyalty_db" {
  length  = 20
  special = true
}

resource "random_password" "fares_db" {
  length  = 20
  special = true
}

resource "random_password" "auth_token_secret" {
  length  = 48
  special = false
}

resource "random_password" "internal_admin_token" {
  length  = 24
  special = false
}

resource "random_password" "litellm_master_key" {
  length  = 48
  special = false
}

resource "random_integer" "chaos_pin" {
  min = 100000
  max = 999999
}

resource "aws_ssm_parameter" "mssql_password" {
  name  = "/straits-air/mssql-sa-password"
  type  = "SecureString"
  value = random_password.mssql.result
}

resource "aws_ssm_parameter" "mysql_root_password" {
  name  = "/straits-air/mysql-root-password"
  type  = "SecureString"
  value = random_password.mysql_root.result
}

resource "aws_ssm_parameter" "loyalty_db_password" {
  name  = "/straits-air/loyalty-db-password"
  type  = "SecureString"
  value = random_password.loyalty_db.result
}

resource "aws_ssm_parameter" "fares_db_password" {
  name  = "/straits-air/fares-db-password"
  type  = "SecureString"
  value = random_password.fares_db.result
}

resource "aws_ssm_parameter" "auth_token_secret" {
  name  = "/straits-air/auth-token-secret"
  type  = "SecureString"
  value = random_password.auth_token_secret.result
}

resource "aws_ssm_parameter" "internal_admin_token" {
  name  = "/straits-air/internal-admin-token"
  type  = "SecureString"
  value = random_password.internal_admin_token.result
}

resource "aws_ssm_parameter" "chaos_pin" {
  name  = "/straits-air/chaos-pin"
  type  = "SecureString"
  value = tostring(random_integer.chaos_pin.result)
}

resource "aws_ssm_parameter" "litellm_master_key" {
  name  = "/straits-air/litellm-master-key"
  type  = "SecureString"
  value = "sk-${random_password.litellm_master_key.result}"
}
