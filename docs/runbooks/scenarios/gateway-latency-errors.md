# gateway-latency-errors

## What it does

Kong adds delay and/or injects 5xx for selected route keys.

## Trigger

- Chaos Lab: **Gateway latency & 5xx**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/gateway-latency-errors" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"delayMs":1200,"errorRate":0.2,"route":"flights"}}'
  ```

## Signals

- Gateway 5xx spikes with healthy upstreams
- RUM/API failures linked to gateway traces
- `X-Chaos-Scenario` and `chaos.injected=true`

## Expected alert

- gateway 5xx rate > 5% for 5 minutes

## Compose vs AWS

- Compose: effects are visible immediately in local Kong proxy metrics.
- AWS: the same behavior is visible through k3s ingress and gateway service.

## Stop

Disable scenario or reset all.

