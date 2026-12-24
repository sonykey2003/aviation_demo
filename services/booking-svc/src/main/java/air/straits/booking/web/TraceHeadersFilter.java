package air.straits.booking.web;

import air.straits.booking.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.util.ContentCachingResponseWrapper;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class TraceHeadersFilter extends OncePerRequestFilter {
  public static final String CHAOS_SCENARIO_ATTR = "chaosScenario";
  private final AppProperties properties;

  public TraceHeadersFilter(AppProperties properties) {
    this.properties = properties;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {
    ContentCachingResponseWrapper wrapped = new ContentCachingResponseWrapper(response);
    try {
      filterChain.doFilter(request, wrapped);
    } finally {
      String traceId = TraceIds.traceId();
      String spanId = TraceIds.spanId();
      wrapped.setHeader("X-Trace-Id", traceId);
      if (!traceId.isBlank() && !spanId.isBlank()) {
        wrapped.setHeader("Server-Timing", "traceparent;desc=\"00-%s-%s-01\"".formatted(traceId, spanId));
      }
      wrapped.setHeader("X-Service-Name", properties.getServiceName());
      Object chaos = request.getAttribute(CHAOS_SCENARIO_ATTR);
      if (chaos instanceof String scenario && !scenario.isBlank()) {
        wrapped.setHeader("X-Chaos-Scenario", scenario);
      }
      wrapped.copyBodyToResponse();
    }
  }
}

