package air.straits.booking.web;

import java.util.Map;
import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
  private final HttpStatus status;
  private final String code;
  private final String chaos;
  private final Map<String, Object> details;

  public ApiException(HttpStatus status, String code, String message) {
    this(status, code, message, null, null);
  }

  public ApiException(
      HttpStatus status, String code, String message, String chaos, Map<String, Object> details) {
    super(message);
    this.status = status;
    this.code = code;
    this.chaos = chaos;
    this.details = details;
  }

  public HttpStatus status() {
    return status;
  }

  public String code() {
    return code;
  }

  public String chaos() {
    return chaos;
  }

  public Map<String, Object> details() {
    return details;
  }
}

