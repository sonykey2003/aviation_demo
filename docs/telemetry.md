# Telemetry model

## Required resource attributes

Every backend process exports:

- `service.name`
- `service.version`
- `deployment.environment` (`non-prod` or `prod`)
- `team`
- `business.unit`
- `service.namespace=straits-air`

Frontends export the same model with `service.name` of `straits-air-web` / `straits-air-mobile`.

## Propagation

- W3C `traceparent`/`tracestate` end to end
- gateway extracts and injects context for all proxied requests
- Kafka/SNS/SQS propagation is explicit via message headers/attributes
- lambda/runner extracts parent context and continues traces

## Logs

Each service emits JSON lines to stdout with:

- `timestamp`, `level`, `service`, `version`, `environment`, `message`
- `trace_id`, `span_id`
- optional context fields (`booking.pnr`, `member.id`, etc.)

OTLP log export is also enabled for correlation in Splunk pipelines.

## Business and AI attributes

- business fields (examples): `booking.pnr`, `flight.number`, `member.id`, `checkin.session_id`
- AI spans include GenAI semantic attributes for operation, model, tokens, cost, tool calls, and evaluation

## Collector pipeline

- **agent collector** receives OTLP from apps (and browser/mobile through `/otlp` proxy)
- **gateway collector** performs:
  - environment normalization
  - masking (`member.id`, email-like patterns)
  - redaction of email/card-like values
  - AI trace sampling (default 5%)
  - routing to:
    - Splunk Observability Cloud (metrics + traces)
    - Splunk HEC (logs)
    - Agent Observability OTLP endpoint (AI traces)

## RUM to APM linkage

Services set:

`Server-Timing: traceparent;desc="00-<traceId>-<spanId>-01"`

This allows browser experience traces to deep-link into backend traces.

