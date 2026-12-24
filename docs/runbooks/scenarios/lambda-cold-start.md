# lambda-cold-start

## What it does

- AWS mode: periodically updates function env to force new execution environments.
- Local mode: runner reloads handler and applies artificial cold-start delay.

## Trigger

- Chaos Lab: **Lambda throttling & cold starts**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/lambda-cold-start" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"delayMs":1500}}'
  ```

## Signals

- `faas.coldstart=true` spans
- longer invocation duration
- scenario attribution on affected spans

## Expected alert

- Lambda p95 duration > baseline for 5 minutes

## Compose vs AWS

- Compose: runner reload path simulates cold-start delay.
- AWS: environment mutation forces fresh execution environments.

## Stop

Disable scenario or reset all.

