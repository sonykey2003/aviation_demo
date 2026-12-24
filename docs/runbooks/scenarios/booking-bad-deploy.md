# booking-bad-deploy

## What it does

Switches booking-svc to a bad version label and injects elevated error/latency behavior.

## Trigger

- Chaos Lab: **Bad deploy · booking-svc**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/booking-bad-deploy" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"errorRate":0.25,"delayMs":1200}}'
  ```

## Signals

- `service.version` changes to configured bad version
- booking create errors increase
- easy before/after comparison by version dimension

## Expected alert

- booking-svc error rate > 10% while `service.version=2.0.1-bad`

## Compose vs AWS

- Compose: version override is local and immediate.
- AWS: version override and behavior changes are visible through k3s deployments.

## Stop

Disable scenario; booking service returns to baseline version flow.

