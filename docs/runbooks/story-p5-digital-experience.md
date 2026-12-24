# Story P.5 — Digital experience

## Goal

Correlate frontend degradation with backend incidents in member redemption flows.

## Preset

Apply `p5-digital-experience`.

## Steps

1. Apply preset and verify:
   - loyalty route latency/errors at gateway
   - booking bad deploy behavior
2. Log in to StraitsMiles and attempt redemption or upgrade.
3. Use RUM + APM links (`Server-Timing` + trace IDs) to pivot from user action to backend services.
4. Compare booking traces by `service.version` to highlight bad deploy impact.

## Suggested detector ideas

- loyalty endpoint p95 latency > 2.5s
- booking-svc error rate > 10% while version is `2.0.1-bad`

## Notification note

When a detector fires, route notifications to ServiceNow/Teams from Splunk alert actions (integration is configured in Splunk, not in this repo).

## Reset

Reset all, then verify booking-svc version returns to baseline.

