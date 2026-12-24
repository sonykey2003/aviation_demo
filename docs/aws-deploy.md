# AWS deployment (summary)

Region target: `ap-southeast-1`.

## Prerequisites

1. AWS credentials are already configured locally (CLI/SSO/profile).
2. Create `deploy/terraform/aws/terraform.tfvars` with at least:
   - `allowed_cidrs = ["<your-public-ip>/32"]`
   - any required optional overrides (for example `otel_python_layer_arn`).
3. Export your ECR account id before image push:

```bash
export AWS_ACCOUNT_ID=<12-digit-account-id>
```

## Flow

1. Provision infrastructure with Terraform.
2. Build and push 13 images to ECR.
3. Build/publish VM artifact for `legacy-fares` and deploy to VM.
4. Fetch kubeconfig for the k3s host and export it.
5. Install/upgrade Helm chart.
6. Seed runs automatically as a Helm hook; verify with job logs.

## Commands

```bash
make tf-init
make tf-plan
make tf-apply
make images
make images-push
make vm-artifact
make vm-deploy
make kubeconfig
export KUBECONFIG="$PWD/.cache/kubeconfig"
make helm-install
kubectl -n core logs job/seed
```

To send AWS telemetry to Splunk (instead of debug-only collector output), set
`observability.gatewayMode: splunk` and provide all required secrets in your
secrets values file: `secrets.splunkRealm`, `secrets.splunkAccessToken`,
`secrets.splunkHecUrl`, `secrets.splunkHecToken`,
`secrets.agentObsOtlpTracesEndpoint`, and `secrets.agentObsApiKey`.

## Bedrock

If using Bedrock models through LiteLLM:

- enable model access in the AWS account/region
- confirm configured model IDs are available in `ap-southeast-1`

## Teardown

```bash
make tf-destroy
```

For budget control, office-hours scheduling can stop/start both EC2 instances.

