package air.straits.booking.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import air.straits.booking.service.BookingService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.beans.factory.annotation.Autowired;

@WebMvcTest(
    controllers = BookingController.class,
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
class ApiExceptionHandlerTest {
  @Autowired private MockMvc mockMvc;

  @MockitoBean private BookingService bookingService;

  @Test
  void validationErrorShapeAndHeaders() throws Exception {
    mockMvc
        .perform(get("/api/bookings/K7Q2XZ"))
        .andExpect(status().isBadRequest())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
        .andExpect(jsonPath("$.error.status").value(400))
        .andExpect(jsonPath("$.error.service").value("booking-svc"))
        .andExpect(jsonPath("$.error.traceId").exists());
  }

  @Test
  void apiExceptionShapeAndHeaders() throws Exception {
    when(bookingService.getBooking("K7Q2XZ", "Tan"))
        .thenThrow(new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Missing"));

    mockMvc
        .perform(get("/api/bookings/K7Q2XZ").param("lastName", "Tan"))
        .andExpect(status().isNotFound())
        .andExpect(header().string("X-Service-Name", "booking-svc"))
        .andExpect(jsonPath("$.error.code").value("BOOKING_NOT_FOUND"))
        .andExpect(jsonPath("$.error.status").value(404))
        .andExpect(jsonPath("$.error.service").value("booking-svc"));
  }

}

