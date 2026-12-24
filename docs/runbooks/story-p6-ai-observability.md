# Story P.6 — AI observability

## Goal

Demonstrate LLM quality/cost/latency observability and trace-linked tool execution.

## Preset

Apply `p6-ai`.

## Steps

1. Apply preset and confirm:
   - `llm-token-spike`
   - `llm-retry-loop`
2. Send assistant prompts from web/mobile/loadgen.
3. Inspect AI traces:
   - multiple `chat` spans per request
   - increased token usage and computed cost
   - tool execution spans and outputs
4. Validate redaction behavior in collector output where message content is captured.

## Suggested detector ideas

- LLM calls per request > 3
- input tokens/request > 5x baseline
- assistant timeout/error rate alarms when timeout scenario is enabled manually

## Notification note

When a detector fires, route notifications to ServiceNow/Teams from Splunk alert actions (integration is configured in Splunk, not in this repo).

## Reset

Reset all scenarios and verify token and retry levels normalize.

