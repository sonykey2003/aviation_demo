package air.straits.booking.web;

import io.opentelemetry.api.trace.Span;

public final class TraceIds {
  private TraceIds() {}

  public static String traceId() {
    String traceId = Span.current().getSpanContext().getTraceId();
    return traceId == null || traceId.equals("00000000000000000000000000000000") ? "" : traceId;
  }

  public static String spanId() {
    String spanId = Span.current().getSpanContext().getSpanId();
    return spanId == null || spanId.equals("0000000000000000") ? "" : spanId;
  }
}

