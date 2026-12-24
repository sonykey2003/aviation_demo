# Story P.4 — APM and tracing

## Goal

Walk from user latency to exact technical root cause across gateway, service, DB and async edges.

## Preset

Apply `p4-apm` in Chaos Lab.

## Steps

1. Apply preset and confirm:
   - `booking-slow-sql`
   - `gateway-latency-errors` (flights route)
   - `kafka-consumer-lag`
2. Run web search/booking, then check-in.
3. Use traces to show:
   - gateway latency injection
   - booking SQL span slowdown
   - producer span to Kafka, then delayed consumer processing
4. Open error feed in Chaos Lab for recent 5xx traces.

## Suggested detector ideas

- booking-svc p90 latency > 2s
- gateway 5xx rate > 5%
- Kafka consumer lag > 50 messages

## Notification note

When a detector fires, route notifications to ServiceNow/Teams from Splunk alert actions (integration is configured in Splunk, not in this repo).

## Reset

Reset all scenarios and verify lag/error trends return to baseline.

