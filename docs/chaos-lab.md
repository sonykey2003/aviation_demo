# Chaos Lab

Chaos Lab is exposed in the web app at `/ops/chaos` and backed by `chaos-control`.

## Access and safety

- Mutating actions require `X-Chaos-Pin`
- PIN is validated by `POST /api/chaos/auth/verify`
- Reads are open within the demo environment
- All scenarios default to **disabled**
- Services fail open when flags are stale/unreachable

## Scenario groups

1. slow-sql (`booking-slow-sql`)
2. gateway (`gateway-latency-errors`)
3. kafka (`kafka-consumer-lag`, `kafka-poison-message`)
4. lambda (`lambda-throttle`, `lambda-cold-start`)
5. llm (`llm-timeout`, `llm-retry-loop`, `llm-token-spike`)
6. loyalty-pod (`loyalty-memory-leak`, `loyalty-crashloop`)
7. bad-deploy (`booking-bad-deploy`)
8. legacy-vm (`legacy-fares-cpu`, `legacy-fares-errors`)

## Presets

- `p3-infrastructure`
- `p4-apm`
- `p5-digital-experience`
- `p6-ai`

Applying a preset resets all flags first, then enables that persona’s scenario mix.

## Monkey controls

- `enabled`, `leashed` (dry run)
- work hours (`startHour`, `endHour`, timezone, weekdays)
- mean/min time between kills
- grouping (`app`, `stack`, `cluster`) affects target selection only
- target namespaces and exceptions
- manual unleash endpoint to force one termination event

Termination modes:

- `k8s-delete` in cluster mode
- `docker-kill` in compose mode only when explicitly enabled
- `simulated` otherwise

## Related runbooks

- [Story P.3 Infrastructure](runbooks/story-p3-infrastructure.md)
- [Story P.4 APM](runbooks/story-p4-apm.md)
- [Story P.5 Digital experience](runbooks/story-p5-digital-experience.md)
- [Story P.6 AI observability](runbooks/story-p6-ai-observability.md)
- [Scenario runbooks](runbooks/scenarios/booking-slow-sql.md)

