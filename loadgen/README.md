# Straits Air load generator

This folder contains k6 journeys for the Straits Air demo backend:

- browse deals and airports
- flight search
- booking creation (card flow)
- loyalty login + redemption
- check-in pipeline (lookup, seat map, complete, boarding-pass polling)
- assistant chat

## Run (container profile in compose)

```bash
docker compose --profile loadgen run --rm k6
```

Or directly:

```bash
docker run --rm -i \
  -e BASE_URL=http://localhost:8080 \
  -e DEMO_MEMBER_PASSWORD=Straits2026! \
  -v "$PWD/loadgen/k6:/scripts:ro" \
  grafana/k6:1.8.3 run /scripts/journeys.js
```

Each request sends `traceparent` and `User-Agent: straits-loadgen/1.0`, and uses `channel: "loadgen"` where applicable.

## Optional browser journey

For Splunk Synthetics browser tests, script this flow:
1. Home page load
2. Search SIN → NRT
3. Open one fare card
4. Login to StraitsMiles
5. Open `/ops/chaos` status panel in read-only mode

