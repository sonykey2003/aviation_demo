# kafka-poison-message

## What it does

checkin-svc emits malformed or missing-field Kafka event payloads.

## Trigger

- Chaos Lab: **Kafka lag & poison messages**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/kafka-poison-message" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"missingFieldRate":0.5}}'
  ```

## Signals

- notify-worker validation failures
- DLQ topic records increase
- `chaos-scenario` message header and span attribute

## Expected alert

- DLQ message rate above baseline for 5 minutes

## Compose vs AWS

- Compose: observe malformed records in local Redpanda DLQ topic.
- AWS: malformed events propagate to SNS/SQS path and surface as delayed boarding passes.

## Stop

Disable scenario or reset all.

