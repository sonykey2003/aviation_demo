# kafka-consumer-lag

## What it does

Slows or pauses `notify-worker` consumption of `checkin.completed`.

## Trigger

- Chaos Lab: **Kafka lag & poison messages**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/kafka-consumer-lag" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"delayMs":4000,"mode":"slow"}}'
  ```

## Signals

- consumer lag growth
- boarding pass polling remains `PENDING`
- consumer spans tagged with chaos attributes

## Expected alert

- Kafka consumer lag > 50 messages for 5 minutes

## Compose vs AWS

- Compose: lag appears on local Redpanda topic metrics.
- AWS: lag appears in k3s Redpanda metrics with downstream SQS/Lambda delay.

## Stop

Disable scenario or reset all.

