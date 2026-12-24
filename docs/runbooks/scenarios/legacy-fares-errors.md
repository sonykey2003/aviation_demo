# legacy-fares-errors

## What it does

Returns configured 5xx responses on legacy fares quote/deals endpoints.

## Trigger

- Chaos Lab: **legacy-fares VM · CPU & errors**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/legacy-fares-errors" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"errorRate":0.3}}'
  ```

## Signals

- legacy-fares error rate rise
- booking-svc propagates as `UPSTREAM_ERROR`
- end-user search/deal failures increase

## Expected alert

- legacy-fares 5xx rate > 5% for 5 minutes

## Compose vs AWS

- Compose: errors emitted by containerized legacy-fares.
- AWS: errors emitted by VM-hosted legacy-fares through selector-less k8s service.

## Stop

Disable scenario or reset all.

