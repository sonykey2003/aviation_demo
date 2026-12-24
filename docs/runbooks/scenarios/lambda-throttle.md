# lambda-throttle

## What it does

- AWS mode: sets Lambda reserved concurrency to 0.
- Local mode: runner simulates throttling and leaves queue messages for retry.

## Trigger

- Chaos Lab: **Lambda throttling & cold starts**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/lambda-throttle" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"reservedConcurrency":0}}'
  ```

## Signals

- throttles > 0
- SQS age grows
- boarding-pass issuance delays

## Expected alert

- Lambda throttles > 0 and queue age increasing

## Compose vs AWS

- Compose: runner simulates throttles and retains messages for retry.
- AWS: chaos-control mutates Lambda reserved concurrency directly.

## Stop

Disable scenario (chaos-control removes reserved concurrency in AWS mode).

