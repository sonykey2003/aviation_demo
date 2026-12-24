# chaos-monkey

## What it does

Automatically or manually selects eligible targets and records termination attempts.

## Trigger paths

- Scheduled loop (if `enabled`, in-window, min-time satisfied, probability hit)
- Manual unleash (`POST /api/chaos/monkey/unleash`)

### Curl examples

```bash
curl -X PATCH "$BASE_URL/api/chaos/monkey/config" \
  -H "Content-Type: application/json" \
  -H "X-Chaos-Pin: $CHAOS_PIN" \
  -d '{"enabled":true,"leashed":true,"grouping":"stack","mode":"simulated"}'

curl -X POST "$BASE_URL/api/chaos/monkey/unleash" \
  -H "X-Chaos-Pin: $CHAOS_PIN"
```

## Modes

- `k8s-delete`: real pod delete
- `docker-kill`: real container kill/start (compose opt-in)
- `simulated`: records only
- `dry-run`: would-terminate records only

## Signals

- `chaos.monkey.terminate` spans
- termination log entries with target and result
- brief service blips/restarts in target namespace

## Expected alert

- repeated termination events or restart spikes in protected namespaces

## Compose vs AWS

- Compose: `docker-kill` mode requires docker-socket access and is optional.
- AWS/k3s: `k8s-delete` mode removes pods in selected namespaces.

## Stop

Disable monkey or keep `leashed=true`.

