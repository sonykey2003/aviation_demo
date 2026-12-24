# llm-retry-loop

## What it does

assistant-svc marks each LLM response invalid and retries up to configured max.

## Trigger

- Chaos Lab: **AI assistant · LLM faults**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/llm-retry-loop" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"maxRetries":6}}'
  ```

## Signals

- multiple LLM `chat` spans in one request trace
- higher token/cost per request
- responses may return `degraded=true`

## Expected alert

- LLM calls per request > 3 for 5 minutes

## Compose vs AWS

- Compose: retries can be demonstrated safely with mock-llm.
- AWS: retries generate the same trace shape with Bedrock-enabled path.

## Stop

Disable scenario or reset all.

