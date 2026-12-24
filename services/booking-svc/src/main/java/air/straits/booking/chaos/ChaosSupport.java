package air.straits.booking.chaos;

import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.api.trace.Tracer;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Component;

@Component
public class ChaosSupport {
  private static final Tracer TRACER = GlobalOpenTelemetry.getTracer("booking-svc");

  public boolean shouldInject(double probability) {
    if (probability <= 0.0) {
      return false;
    }
    if (probability >= 1.0) {
      return true;
    }
    return ThreadLocalRandom.current().nextDouble() < probability;
  }

  public void markSpan(ChaosFault fault) {
    Span span = Span.current();
    span.setAttribute("chaos.scenario", fault.scenario());
    span.setAttribute("chaos.injected", true);
    span.setAttribute("chaos.fault", fault.flagKey());
    for (Map.Entry<String, Object> e : fault.params().entrySet()) {
      String key = "chaos.param." + toSnakeCase(e.getKey());
      Object value = e.getValue();
      if (value instanceof Integer i) {
        span.setAttribute(key, i.longValue());
      } else if (value instanceof Long l) {
        span.setAttribute(key, l);
      } else if (value instanceof Double d) {
        span.setAttribute(key, d);
      } else if (value instanceof Float f) {
        span.setAttribute(key, f.doubleValue());
      } else if (value instanceof Boolean b) {
        span.setAttribute(key, b);
      } else if (value != null) {
        span.setAttribute(key, String.valueOf(value));
      }
    }
  }

  public void injectDelay(ChaosFault fault, long delayMs) {
    Span injectSpan = TRACER.spanBuilder("chaos.inject").setSpanKind(SpanKind.INTERNAL).startSpan();
    try {
      injectSpan.setAttribute("chaos.scenario", fault.scenario());
      injectSpan.setAttribute("chaos.injected", true);
      injectSpan.setAttribute("chaos.fault", fault.flagKey());
      injectSpan.setAttribute("chaos.param.delay_ms", delayMs);
      if (delayMs > 0) {
        Thread.sleep(delayMs);
      }
    } catch (InterruptedException ex) {
      injectSpan.recordException(ex);
      injectSpan.setStatus(StatusCode.ERROR);
      Thread.currentThread().interrupt();
    } finally {
      injectSpan.end();
    }
  }

  public long intParam(ChaosFault fault, String key, long defaultValue) {
    Object value = fault.params().get(key);
    if (value instanceof Integer i) {
      return i.longValue();
    }
    if (value instanceof Long l) {
      return l;
    }
    if (value instanceof Double d) {
      return Math.round(d);
    }
    return defaultValue;
  }

  public double doubleParam(ChaosFault fault, String key, double defaultValue) {
    Object value = fault.params().get(key);
    if (value instanceof Integer i) {
      return i.doubleValue();
    }
    if (value instanceof Long l) {
      return l.doubleValue();
    }
    if (value instanceof Double d) {
      return d;
    }
    return defaultValue;
  }

  public String stringParam(ChaosFault fault, String key, String defaultValue) {
    Object value = fault.params().get(key);
    return value == null ? defaultValue : String.valueOf(value);
  }

  public boolean isFresh(ChaosFlagsSnapshot snapshot, Duration staleAfter) {
    return snapshot != null
        && snapshot.generatedAt() != null
        && snapshot.generatedAt().plus(staleAfter).isAfter(java.time.Instant.now());
  }

  private String toSnakeCase(String camel) {
    StringBuilder out = new StringBuilder(camel.length() + 8);
    for (int i = 0; i < camel.length(); i++) {
      char c = camel.charAt(i);
      if (Character.isUpperCase(c)) {
        out.append('_').append(Character.toLowerCase(c));
      } else {
        out.append(c);
      }
    }
    return out.toString();
  }
}

