# loyalty-crashloop

## What it does

loyalty-svc exits shortly after startup while the flag is enabled.

## Trigger

- Chaos Lab: **loyalty-svc memory leak & CrashLoop**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/loyalty-crashloop" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true}'
  ```

## Signals

- CrashLoopBackOff / high restart count
- loyalty API calls fail through gateway
- startup spans log chaos scenario

## Expected alert

- loyalty pod restarts > 3 in 10 minutes

## Compose vs AWS

- Compose: service restarts in local container runtime.
- AWS: CrashLoopBackOff is visible in k3s workload status and APM errors.

## Stop

Disable scenario or reset all; service should stabilize after restart.

