# llm-token-spike

## What it does

Inflates assistant prompt context and scales `max_tokens`.

## Trigger

- Chaos Lab: **AI assistant · LLM faults**
- API:
  ```bash
  curl -X PUT "$BASE_URL/api/chaos/scenarios/llm-token-spike" \
    -H "Content-Type: application/json" \
    -H "X-Chaos-Pin: $CHAOS_PIN" \
    -d '{"enabled":true,"params":{"promptMultiplier":5,"maxTokensMultiplier":4}}'
  ```

## Signals

- sharp rise in `gen_ai.usage.input_tokens`
- increased `gen_ai.usage.cost_usd`
- AI cost dashboards spike without backend errors

## Expected alert

- assistant token usage/request > 5x baseline

## Compose vs AWS

- Compose: token spike visible with mock-llm cost/usage attributes.
- AWS: same spike shape appears with Bedrock usage dimensions.

## Stop

Disable scenario or reset all.

