# llm-timeout

## What it does

assistant-svc uses a much shorter timeout on selected LLM calls.

## Trigger

- Chaos Lab: **AI assistant · LLM faults**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/llm-timeout" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"timeoutMs":800,"probability":0.8}}'
  ```

## Signals

- assistant 504 responses (`LLM_TIMEOUT`)
- `chat` spans with `error.type=timeout`
- increased assistant error rate

## Expected alert

- assistant timeout/error rate above baseline for 5 minutes

## Compose vs AWS

- Compose: timeout is visible against local mock-llm/litellm chain.
- AWS: timeout applies with Bedrock-backed or mock-backed LiteLLM path.

## Stop

Disable scenario or reset all.

