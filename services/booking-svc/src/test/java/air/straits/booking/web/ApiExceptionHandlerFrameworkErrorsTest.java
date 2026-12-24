package air.straits.booking.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import air.straits.booking.service.FlightSearchService;
import air.straits.booking.service.FlightStatusService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@WebMvcTest(
    controllers = {FlightController.class, ApiExceptionHandlerFrameworkErrorsTest.ThrowingController.class},
    excludeAutoConfiguration = {
      SecurityAutoConfiguration.class,
      SecurityFilterAutoConfiguration.class,
      UserDetailsServiceAutoConfiguration.class
    })
@Import({ApiExceptionHandler.class, TraceHeadersFilter.class})
@TestPropertySource(
    properties = {
      "straits.service-name=booking-svc",
      "straits.service-version=1.4.2",
      "straits.deployment-environment=non-prod"
    })
class ApiExceptionHandlerFrameworkErrorsTest {
  @Autowired private MockMvc mockMvc;

  @MockitoBean private FlightSearchService flightSearchService;
  @MockitoBean private FlightStatusService flightStatusService;

  @Test
  void invalidDateReturnsValidationError() throws Exception {
    mockMvc
        .perform(
            get("/api/flights/search")
                .param("from", "SIN")
                .param("to", "LHR")
                .param("date", "2026-13-45"))
        .andExpect(status().isBadRequest())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
        .andExpect(jsonPath("$.error.status").value(400))
        .andExpect(jsonPath("$.error.service").value("booking-svc"));
  }

  @Test
  void unsupportedMethodReturnsMethodNotAllowed() throws Exception {
    mockMvc
        .perform(delete("/api/flights/search"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("METHOD_NOT_ALLOWED"))
        .andExpect(jsonPath("$.error.status").value(405))
        .andExpect(jsonPath("$.error.service").value("booking-svc"));
  }

  @Test
  void noResourceReturnsNotFound() throws Exception {
    mockMvc
        .perform(get("/api/test/no-resource"))
        .andExpect(status().isNotFound())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("NOT_FOUND"))
        .andExpect(jsonPath("$.error.status").value(404))
        .andExpect(jsonPath("$.error.service").value("booking-svc"));
  }

  @RestController
  static class ThrowingController {
    @GetMapping("/api/test/no-resource")
    void noResource() throws NoResourceFoundException {
      throw new NoResourceFoundException(HttpMethod.GET, "/api/nope");
    }
  }
}
