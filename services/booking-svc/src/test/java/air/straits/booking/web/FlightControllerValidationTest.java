package air.straits.booking.web;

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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
    controllers = FlightController.class,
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
class FlightControllerValidationTest {
  @Autowired private MockMvc mockMvc;

  @MockitoBean private FlightSearchService flightSearchService;
  @MockitoBean private FlightStatusService flightStatusService;

  @Test
  void missingDateReturnsValidationError() throws Exception {
    mockMvc
        .perform(get("/api/flights/search").param("from", "SIN").param("to", "LHR"))
        .andExpect(status().isBadRequest())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
        .andExpect(jsonPath("$.error.status").value(400));
  }

  @Test
  void invalidCabinReturnsValidationError() throws Exception {
    mockMvc
        .perform(
            get("/api/flights/search")
                .param("from", "SIN")
                .param("to", "LHR")
                .param("date", "2026-12-28")
                .param("cabin", "suite"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
        .andExpect(jsonPath("$.error.status").value(400));
  }
}
