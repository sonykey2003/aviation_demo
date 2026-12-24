resource "local_file" "helm_values_aws" {
  content = yamlencode({
    global = {
      createNamespaces      = false
      imageRegistry         = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com/straits-air"
      imageTag              = var.image_tag
      imagePullSecret       = "ecr-pull"
      deploymentEnvironment = "non-prod"
      awsMode               = "aws"
    }
    legacyFares = {
      vmIp = aws_instance.legacy_vm.private_ip
    }
    aws = {
      snsTopicArn        = aws_sns_topic.checkin_events.arn
      boardingPassTable  = aws_dynamodb_table.boarding_passes.name
      kioskSessionsTable = aws_dynamodb_table.kiosk_sessions.name
      lambdaName         = aws_lambda_function.boarding_pass.function_name
    }
    observability = {
      gatewayMode = "debug"
    }
  })
  filename             = "${path.module}/../../helm/straits-air/values-aws.generated.yaml"
  file_permission      = "0600"
  directory_permission = "0700"
}

resource "local_file" "helm_values_secrets" {
  content = yamlencode({
    secrets = {
      mssqlSaPassword            = random_password.mssql.result
      mysqlRootPassword          = random_password.mysql_root.result
      loyaltyDbPassword          = random_password.loyalty_db.result
      faresDbPassword            = random_password.fares_db.result
      authTokenSecret            = random_password.auth_token_secret.result
      internalAdminToken         = random_password.internal_admin_token.result
      chaosPin                   = tostring(random_integer.chaos_pin.result)
      demoMemberPassword         = "Straits2026!"
      litellmMasterKey           = "sk-${random_password.litellm_master_key.result}"
      splunkAccessToken          = ""
      splunkRealm                = ""
      splunkHecUrl               = ""
      splunkHecToken             = ""
      agentObsApiKey             = ""
      agentObsOtlpTracesEndpoint = ""
    }
  })
  filename             = "${path.module}/../../helm/straits-air/values-secrets.generated.yaml"
  file_permission      = "0600"
  directory_permission = "0700"
}
