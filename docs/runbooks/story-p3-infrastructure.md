# Story P.3 — Infrastructure

## Goal

Show pod/VM/Lambda infrastructure stress and isolation in one workflow.

## Preset

Apply `p3-infrastructure` in Chaos Lab.

## Steps

1. Open `/ops/chaos`, unlock with PIN, apply preset.
2. Verify active scenarios: `loyalty-crashloop`, `legacy-fares-cpu`, `lambda-throttle`.
3. Trigger user journeys:
   - loyalty login (expect failures from crashloop)
   - deals/search route calling legacy fares
   - check-in completion (boarding pass stalls due to throttle)
4. In Splunk:
   - Infrastructure view: loyalty pod restarts and VM CPU
   - APM: route errors and cross-service impact
   - Queue/age metrics show backlog while Lambda is throttled

## Suggested detector ideas

- loyalty pod restarts > 3 in 10 minutes
- VM CPU > 85% for 5 minutes
- Lambda throttles > 0

## Notification note

When a detector fires, route notifications to ServiceNow/Teams from Splunk alert actions (integration is configured in Splunk, not in this repo).

## Reset

Use **Reset all** in Chaos Lab and confirm statuses recover.

