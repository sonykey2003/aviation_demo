SHELL := /bin/sh

COMPOSE := docker compose
TF_DIR := deploy/terraform/aws
HELM_CHART := deploy/helm/straits-air
AWS_REGION ?= ap-southeast-1

.PHONY: env up down ps logs seed up-splunk loadtest test validate images images-push vm-artifact vm-deploy tf-init tf-plan tf-apply tf-destroy kubeconfig ecr-refresh helm-install

env:
	@echo "Ensuring .env exists"
	@[ -f .env ] || cp .env.example .env

up:
	@echo "Starting local stack"
	$(COMPOSE) up -d --build

up-splunk:
	@echo "Starting local stack with Splunk gateway config"
	$(COMPOSE) -f docker-compose.yml -f deploy/compose/docker-compose.splunk.yml up -d --build

down:
	@echo "Stopping local stack"
	$(COMPOSE) down --remove-orphans

ps:
	@echo "Listing running services"
	$(COMPOSE) ps

logs:
	@echo "Streaming logs"
	$(COMPOSE) logs -f --tail=200

seed:
	@echo "Running seed job"
	$(COMPOSE) run --rm seed

loadtest:
	@echo "Running k6 loadgen profile"
	$(COMPOSE) --profile loadgen run --rm k6

test:
	@echo "Running repository test matrix"
	cd apps/web && npm ci && npm run typecheck && npm test && npm run build
	cd apps/mobile && npm ci && npx tsc --noEmit && npm test -- --watchAll=false
	cd services/loyalty-svc && npm ci && npm run build && npm test
	cd services/chaos-control && npm ci && npm run build && npm test
	cd services/gateway && npm ci && npm test
	python3 -m venv .cache/venv-make-test && . .cache/venv-make-test/bin/activate && \
		pip install -U pip && \
		pip install -e services/py-common -r services/py-common/requirements-dev.txt \
		-r services/checkin-svc/requirements.txt -r services/notify-worker/requirements.txt \
		-r services/boarding-pass-lambda/requirements-runner.txt -r services/assistant-svc/requirements.txt \
		-r services/mock-llm/requirements.txt && \
		for d in py-common checkin-svc notify-worker boarding-pass-lambda assistant-svc mock-llm litellm; do (cd services/$$d && python -m pytest -q) || exit 1; done
	cd services/legacy-fares && export DOTNET_CLI_HOME=$$(pwd)/../../.cache/dotnet-home NUGET_PACKAGES=$$(pwd)/../../.cache/nuget DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 && dotnet test LegacyFares.sln -c Release
	cd services/booking-svc && mvn -B -ntp verify
	python3 -m venv .cache/venv-seed && . .cache/venv-seed/bin/activate && pip install -r seed/requirements.txt -r seed/requirements-dev.txt && python -m pytest -q -c seed/pytest.ini seed/tests

validate:
	@echo "Running deployment validation"
	python3 -m venv .cache/venv-wp6 && . .cache/venv-wp6/bin/activate && pip install -q PyYAML==6.0.5 && python deploy/scripts/validate_deploy.py
	HELM_CONFIG_HOME=$$(pwd)/.cache/helm/config HELM_CACHE_HOME=$$(pwd)/.cache/helm/cache HELM_DATA_HOME=$$(pwd)/.cache/helm/data \
		helm lint $(HELM_CHART) -f $(HELM_CHART)/values-ci.yaml
	HELM_CONFIG_HOME=$$(pwd)/.cache/helm/config HELM_CACHE_HOME=$$(pwd)/.cache/helm/cache HELM_DATA_HOME=$$(pwd)/.cache/helm/data \
		helm template straits-air $(HELM_CHART) -f $(HELM_CHART)/values-ci.yaml > .cache/rendered.yaml
	. .cache/venv-wp6/bin/activate && python deploy/scripts/validate_rendered.py .cache/rendered.yaml
	TF_CLI_CONFIG_FILE=/dev/null terraform fmt -check -recursive deploy/terraform

images:
	@echo "Building local images"
	docker build -t straits-air/web:dev apps/web
	docker build -t straits-air/gateway:dev services/gateway
	docker build -t straits-air/booking-svc:dev services/booking-svc
	docker build -t straits-air/legacy-fares:dev services/legacy-fares
	docker build -t straits-air/loyalty-svc:dev services/loyalty-svc
	docker build -t straits-air/chaos-control:dev services/chaos-control
	docker build -t straits-air/checkin-svc:dev -f services/checkin-svc/Dockerfile services
	docker build -t straits-air/notify-worker:dev -f services/notify-worker/Dockerfile services
	docker build -t straits-air/boarding-pass-runner:dev -f services/boarding-pass-lambda/Dockerfile services
	docker build -t straits-air/assistant-svc:dev -f services/assistant-svc/Dockerfile services
	docker build -t straits-air/mock-llm:dev -f services/mock-llm/Dockerfile services
	docker build -t straits-air/litellm:dev services/litellm
	docker build -t straits-air/seed:dev seed

images-push:
	@test -n "$(AWS_ACCOUNT_ID)" || (echo "AWS_ACCOUNT_ID is required" && exit 1)
	@echo "Pushing images to ECR"
	aws ecr get-login-password --region $(AWS_REGION) | docker login --username AWS --password-stdin $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com
	@for img in web gateway booking-svc legacy-fares loyalty-svc chaos-control checkin-svc notify-worker boarding-pass-runner assistant-svc mock-llm litellm seed; do \
		docker tag straits-air/$$img:dev $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com/straits-air/$$img:latest; \
		docker push $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com/straits-air/$$img:latest; \
	done

vm-artifact:
	@echo "Building legacy-fares VM artifact and uploading supporting files"
	export DOTNET_CLI_HOME=$$(pwd)/.cache/dotnet-home NUGET_PACKAGES=$$(pwd)/.cache/nuget DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 && \
		dotnet publish services/legacy-fares/src/LegacyFares/LegacyFares.csproj -c Release -r linux-arm64 --self-contained true -o .cache/legacy-fares-linux-arm64
	tar -C .cache/legacy-fares-linux-arm64 -czf .cache/legacy-fares-linux-arm64.tar.gz .
	BUCKET=$$(terraform -chdir=$(TF_DIR) output -raw artifacts_bucket) && \
		aws s3 cp .cache/legacy-fares-linux-arm64.tar.gz s3://$$BUCKET/legacy-fares/legacy-fares-linux-arm64.tar.gz --region $(AWS_REGION)
	@if [ -f .cache/otelcol-contrib_0.167.0_linux_arm64.rpm ]; then \
		BUCKET=$$(terraform -chdir=$(TF_DIR) output -raw artifacts_bucket) && \
		aws s3 cp .cache/otelcol-contrib_0.167.0_linux_arm64.rpm s3://$$BUCKET/otel/otelcol-contrib_0.167.0_linux_arm64.rpm --region $(AWS_REGION); \
	fi

vm-deploy:
	@echo "Deploying legacy-fares on VM through SSM"
	VM_ID=$$(terraform -chdir=$(TF_DIR) output -raw vm_instance_id) && \
		aws ssm send-command --region $(AWS_REGION) \
			--instance-ids "$$VM_ID" \
			--document-name "AWS-RunShellScript" \
			--comment "Deploy Straits legacy-fares" \
			--parameters commands='["sudo /usr/local/bin/deploy-legacy-fares.sh"]'

tf-init:
	@echo "Initializing Terraform"
	terraform -chdir=$(TF_DIR) init

tf-plan:
	@echo "Planning Terraform changes"
	terraform -chdir=$(TF_DIR) plan

tf-apply:
	@echo "Applying Terraform changes"
	terraform -chdir=$(TF_DIR) apply

tf-destroy:
	@echo "Destroying Terraform resources"
	terraform -chdir=$(TF_DIR) destroy

kubeconfig:
	@echo "Fetching k3s kubeconfig over SSM"
	mkdir -p .cache
	K3S_ID=$$(terraform -chdir=$(TF_DIR) output -raw k3s_instance_id) && \
	EIP=$$(terraform -chdir=$(TF_DIR) output -raw k3s_public_ip) && \
	CMD_ID=$$(aws ssm send-command --region $(AWS_REGION) \
		--instance-ids "$$K3S_ID" \
		--document-name "AWS-RunShellScript" \
		--parameters commands='["sudo cat /etc/rancher/k3s/k3s.yaml"]' \
		--query "Command.CommandId" --output text) && \
	aws ssm wait command-executed --region $(AWS_REGION) --command-id "$$CMD_ID" --instance-id "$$K3S_ID" && \
	aws ssm get-command-invocation --region $(AWS_REGION) --command-id "$$CMD_ID" --instance-id "$$K3S_ID" --query StandardOutputContent --output text > .cache/kubeconfig && \
	sed -i.bak "s/127.0.0.1/$$EIP/g" .cache/kubeconfig
	@echo ".cache/kubeconfig written"

ecr-refresh:
	@echo "Refreshing ECR image pull secrets on k3s host"
	K3S_ID=$$(terraform -chdir=$(TF_DIR) output -raw k3s_instance_id) && \
		aws ssm send-command --region $(AWS_REGION) \
			--instance-ids "$$K3S_ID" \
			--document-name "AWS-RunShellScript" \
			--comment "Refresh ECR pull secrets" \
			--parameters commands='["sudo /usr/local/bin/straits-ecr-refresh.sh"]'

helm-install:
	@echo "Installing/upgrading straits-air Helm chart"
	CMD="helm --kubeconfig $$(pwd)/.cache/kubeconfig upgrade --install straits-air $(HELM_CHART) --timeout 20m -f $(HELM_CHART)/values-aws.generated.yaml -f $(HELM_CHART)/values-secrets.generated.yaml"; \
	if [ -f $(HELM_CHART)/values-secrets.local.yaml ]; then \
		CMD="$$CMD -f $(HELM_CHART)/values-secrets.local.yaml"; \
	fi; \
	eval "$$CMD"
