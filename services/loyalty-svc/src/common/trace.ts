import { isSpanContextValid, trace } from "@opentelemetry/api";

export function currentTrace(): { traceId: string; spanId: string } {
  const context = trace.getActiveSpan()?.spanContext();
  if (!context || !isSpanContextValid(context)) {
    return { traceId: "", spanId: "" };
  }
  return { traceId: context.traceId, spanId: context.spanId };
}

export function serverTiming(traceId: string, spanId: string): string {
  if (!traceId || !spanId) {
    return 'traceparent;desc=""';
  }
  return `traceparent;desc="00-${traceId}-${spanId}-01"`;
}
