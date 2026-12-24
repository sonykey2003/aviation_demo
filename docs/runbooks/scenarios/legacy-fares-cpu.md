# legacy-fares-cpu

## What it does

Runs CPU burner threads on the VM-hosted `legacy-fares` process.

## Trigger

- Chaos Lab: **legacy-fares VM · CPU & errors**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/legacy-fares-cpu" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"burnRate":0.9}}'
  ```

## Signals

- VM CPU saturation
- higher fares quote latency
- trace crosses k8s caller -> VM service

## Expected alert

- VM CPU > 85% for 5 minutes

## Compose vs AWS

- Compose: CPU burner runs in containerized legacy-fares.
- AWS: CPU burner targets the VM-hosted `legacy-fares` systemd process.

## Stop

Disable scenario or reset all.

