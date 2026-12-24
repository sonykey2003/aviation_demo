# Local run

## Prerequisites

- Docker Desktop (allocate at least 10 GB RAM)
- Node 26 + npm
- Python 3.12+ (3.14 works for tests)

Apple Silicon note: MSSQL runs as `linux/amd64` under emulation.

## Quick start

```bash
make env
make up
make seed
```

Default URLs:

- Web: `http://localhost:8080`
- Gateway: `http://localhost:8000`
- Chaos-control: `http://localhost:8090`
- OTLP agent: `http://localhost:4318`

## Demo credentials

See [.env.example](../.env.example) for the demo password variable. Default in WP7 seed/tests is `Straits2026!`.

Demo member IDs:

- `SM10000001`
- `SM10000002`
- `SM10000003`
- `SM10000004`
- `SM10000005`

## Splunk mode

Use the compose override that switches to the Splunk-exporting collector config:

```bash
docker compose -f docker-compose.yml -f deploy/compose/docker-compose.splunk.yml up -d
```

## Common troubleshooting

- Run `docker compose ps` and verify health checks
- Re-run `make seed` after stack restarts
- If env vars changed, recreate: `docker compose up -d --force-recreate`

