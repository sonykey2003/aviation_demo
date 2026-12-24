# loyalty-memory-leak

## What it does

loyalty-svc allocates memory continuously at `mbPerMinute` while enabled.

## Trigger

- Chaos Lab: **loyalty-svc memory leak & CrashLoop**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/loyalty-memory-leak" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"mbPerMinute":150}}'
  ```

## Signals

- container memory climbs toward limit
- eventual OOMKill/restart at low limits
- requests still tagged with scenario while active

## Expected alert

- loyalty pod memory > 85% for 5 minutes

## Compose vs AWS

- Compose: memory pressure is visible in container metrics and response latency.
- AWS: k3s pod memory pressure can escalate into restart loops depending on limits.

## Stop

Disable scenario (service releases retained memory) or reset all.

