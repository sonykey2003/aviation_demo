package air.straits.booking.web;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import air.straits.booking.service.BookingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
    controllers = InternalController.class,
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
class InternalControllerValidationTest {
  @Autowired private MockMvc mockMvc;

  @MockitoBean private BookingService bookingService;

  @Test
  void invalidCabinRejectedBeforeServiceCall() throws Exception {
    mockMvc
        .perform(
            patch("/internal/bookings/K7Q2XZ/cabin")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"cabin\":\"suite\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
        .andExpect(jsonPath("$.error.status").value(400));

    verifyNoInteractions(bookingService);
  }
}
