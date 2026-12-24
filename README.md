# Straits Air demo mono-repo

Straits Air is a **fictional airline** used for observability demos. It does **not** use Singapore Airlines assets, systems, data, trademarks, logos, or copy.

## Architecture

- Full diagrams and service flows: [docs/architecture.md](docs/architecture.md)
- Telemetry contract and pipelines: [docs/telemetry.md](docs/telemetry.md)

| Domain | Services |
|---|---|
| Web/API edge | `web`, `gateway`, `chaos-control` |
| Commercial core | `booking-svc`, `legacy-fares`, `loyalty-svc` |
| Airport ops | `checkin-svc`, `notify-worker`, `boarding-pass-lambda` |
| AI | `assistant-svc`, `litellm`, `mock-llm` |
| Data/infra | `mssql`, `mysql`, `redpanda`, `aws-local`, `otel-agent`, `otel-gateway`, `seed` |

## Quick start (local compose)

```bash
make env
make up
make seed
```

Default endpoints:

- Web: `http://localhost:8080`
- Gateway: `http://localhost:8000`
- Chaos Lab: `http://localhost:8080/ops/chaos`

## Demo member accounts and PNRs

- Member IDs: `SM10000001` / `SM10000002` / `SM10000003` / `SM10000004` / `SM10000005`
- Seeded demo PNRs: `K7Q2XZ`, `M3P8RA`, `B9T4WK`, `H5N2CJ`, `Z8F6LD`, `G4V7YP`
- Password: `DEMO_MEMBER_PASSWORD` (default `Straits2026!`)

## Chaos Lab

Chaos Lab is the operational control UI at `/ops/chaos`, using a PIN gate (`CHAOS_PIN`) for mutating actions.

- scenario and monkey details: [docs/chaos-lab.md](docs/chaos-lab.md)
- scenario runbooks: [docs/runbooks/scenarios/booking-slow-sql.md](docs/runbooks/scenarios/booking-slow-sql.md)

## Environment reference

| Variable | Purpose |
|---|---|
| `DEMO_MEMBER_PASSWORD` | Demo account password used by seed and loadgen |
| `INTERNAL_ADMIN_TOKEN` | Required by seed loaders hitting `/internal/admin/seed` |
| `CHAOS_PIN` | Required for Chaos Lab mutating APIs (`X-Chaos-Pin`) |
| `DEPLOYMENT_ENVIRONMENT` | `non-prod`/`prod` resource attribute |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP HTTP base endpoint for backend services |
| `SPLUNK_REALM` / `SPLUNK_ACCESS_TOKEN` | Splunk Observability ingest config |
| `SPLUNK_HEC_URL` / `SPLUNK_HEC_TOKEN` | Splunk Platform HEC log export |
| `AGENT_OBS_OTLP_TRACES_ENDPOINT` / `AGENT_OBS_API_KEY` / `AGENT_OBS_PROJECT` / `AGENT_OBS_LOG_STREAM` | Agent Observability export keys |
| `AWS_ACCOUNT_ID` | Required for `make images-push` and ECR tagging |

See [.env.example](.env.example) for the full list and defaults.

## Splunk switching, RUM and trace deep links

- Compose debug collector: default in `make up`
- Compose Splunk collector: `docker compose -f docker-compose.yml -f deploy/compose/docker-compose.splunk.yml up -d`
- Browser RUM is config-gated via env/Helm values (`SPLUNK_RUM_REALM` + `SPLUNK_RUM_TOKEN` in compose, `observability.rumRealm` + `secrets.splunkRumToken` in Helm)
- Gateway and app responses include trace references (`X-Trace-Id`, `Server-Timing`) for RUM/APM pivoting

## AWS deployment and cost

- Deployment sequence and prerequisites: [docs/aws-deploy.md](docs/aws-deploy.md)
- Estimated cost profile: [docs/cost-estimate.md](docs/cost-estimate.md)

## Mobile

Expo Go and API base override details: [docs/mobile.md](docs/mobile.md)

## Runbooks

- [Story P.3 Infrastructure](docs/runbooks/story-p3-infrastructure.md)
- [Story P.4 APM](docs/runbooks/story-p4-apm.md)
- [Story P.5 Digital experience](docs/runbooks/story-p5-digital-experience.md)
- [Story P.6 AI observability](docs/runbooks/story-p6-ai-observability.md)

## Repository layout

- `apps/web`, `apps/mobile` – channels
- `services/*` – backend services and shared Python package
- `deploy/*` – compose, Helm, Terraform, collectors, VM scripts
- `seed/*` – deterministic seed generator + loader
- `loadgen/*` – k6 load journeys
- `docs/*` – architecture, runbooks, operations docs

## CI

- `.github/workflows/ci.yml` runs language tests, deploy lint, and WP7 checks
- `.github/workflows/images.yml` builds 13 runtime images and can push on manual dispatch

## Troubleshooting

- **Apple Silicon + MSSQL:** first startup is slower due to amd64 emulation.
- **Docker memory:** allocate at least 10 GB to Docker Desktop.
- **Changed env vars:** recreate containers: `docker compose up -d --force-recreate`.
- **Bedrock path:** ensure model access is enabled in `ap-southeast-1` before enabling `straits-bedrock`.

