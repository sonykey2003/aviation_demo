package air.straits.booking.web;

import air.straits.booking.config.AppProperties;
import jakarta.validation.ConstraintViolationException;
import jakarta.servlet.http.HttpServletRequest;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class ApiExceptionHandler {
  private final AppProperties properties;

  public ApiExceptionHandler(AppProperties properties) {
    this.properties = properties;
  }

  @ExceptionHandler(ApiException.class)
  ResponseEntity<Map<String, Object>> handleApiException(ApiException ex) {
    return ResponseEntity.status(ex.status())
        .body(error(ex.code(), ex.getMessage(), ex.status().value(), ex.chaos(), ex.details()));
  }

  @ExceptionHandler({
    MethodArgumentNotValidException.class,
    BindException.class,
    ConstraintViolationException.class,
    IllegalArgumentException.class,
    DateTimeParseException.class,
    MissingServletRequestParameterException.class,
    MethodArgumentTypeMismatchException.class,
    HttpMessageNotReadableException.class
  })
  ResponseEntity<Map<String, Object>> handleValidation(Exception ex) {
    Map<String, Object> details = new LinkedHashMap<>();
    if (ex instanceof MethodArgumentNotValidException manv) {
      details.put(
          "fields",
          manv.getBindingResult().getFieldErrors().stream()
              .collect(Collectors.toMap(e -> e.getField(), e -> e.getDefaultMessage(), (a, b) -> a)));
    }
    return ResponseEntity.badRequest()
        .body(error("VALIDATION_ERROR", ex.getMessage(), 400, null, details.isEmpty() ? null : details));
  }

  @ExceptionHandler(NoResourceFoundException.class)
  ResponseEntity<Map<String, Object>> handleNotFound(NoResourceFoundException ex) {
    return ResponseEntity.status(HttpStatus.NOT_FOUND)
        .body(error("NOT_FOUND", ex.getMessage(), 404, null, null));
  }

  @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
  ResponseEntity<Map<String, Object>> handleMethodNotAllowed(HttpRequestMethodNotSupportedException ex) {
    return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
        .body(error("METHOD_NOT_ALLOWED", ex.getMessage(), 405, null, null));
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<Map<String, Object>> handleUnhandled(Exception ex, HttpServletRequest request) {
    String chaos = null;
    Object scenario = request.getAttribute(TraceHeadersFilter.CHAOS_SCENARIO_ATTR);
    if (scenario instanceof String s && !s.isBlank()) {
      chaos = s;
    }
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
        .body(error("INTERNAL_ERROR", ex.getMessage(), 500, chaos, null));
  }

  private Map<String, Object> error(
      String code, String message, int status, String chaos, Map<String, Object> details) {
    Map<String, Object> inner = new LinkedHashMap<>();
    inner.put("code", code);
    inner.put("message", message);
    inner.put("status", status);
    inner.put("traceId", TraceIds.traceId());
    inner.put("service", properties.getServiceName());
    inner.put("chaos", chaos);
    inner.put("details", details);
    return Map.of("error", inner);
  }
}

