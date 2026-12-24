# booking-slow-sql

## What it does

Injects `WAITFOR DELAY` before booking-svc search/booking DB work.

## Trigger

- Chaos Lab card: **Slow SQL · booking-svc**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/booking-slow-sql" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"delayMs":2500,"probability":0.5}}'
  ```

## Signals

- booking-svc latency increase
- long MSSQL spans in trace waterfall
- `chaos.scenario=booking-slow-sql`

## Expected alert

- booking-svc p90 latency > 2 seconds for 5 minutes

## Compose vs AWS

- Compose: MSSQL is containerized in `docker compose`, so delays coincide with local container CPU pressure.
- AWS: MSSQL runs in k3s; delays propagate through the same gateway and booking-svc path.

## Stop

Disable scenario or reset all.

