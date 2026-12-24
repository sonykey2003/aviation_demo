package air.straits.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

import air.straits.booking.chaos.ChaosClient;
import air.straits.booking.chaos.ChaosSupport;
import air.straits.booking.client.FaresClient;
import air.straits.booking.client.LoyaltyClient;
import air.straits.booking.config.AppProperties;
import air.straits.booking.model.CreateBookingRequest;
import air.straits.booking.repo.BookingRepository;
import air.straits.booking.repo.ScheduleRepository;
import air.straits.booking.web.ApiException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class BookingValidationTest {
  @Test
  void rejectsInfantsOverAdults() {
    BookingService service = service();
    ApiException ex =
        assertThrows(
            ApiException.class,
            () ->
                service.createBooking(
                    new CreateBookingRequest(
                        List.of(segment("SIN", "LHR", "2026-12-28")),
                        List.of(passenger("adult"), passenger("infant"), passenger("infant")),
                        new CreateBookingRequest.ContactInput("demo@example.com", "+65 8000"),
                        new CreateBookingRequest.PaymentInput("card", "4242", "Demo User", null, null),
                        "web")));
    assertEquals("VALIDATION_ERROR", ex.code());
  }

  @Test
  void rejectsInvalidReturnSegments() {
    BookingService service = service();
    ApiException ex =
        assertThrows(
            ApiException.class,
            () ->
                service.createBooking(
                    new CreateBookingRequest(
                        List.of(
                            segment("SIN", "LHR", "2026-12-28"),
                            segment("SIN", "CDG", "2026-12-27")),
                        List.of(passenger("adult")),
                        new CreateBookingRequest.ContactInput("demo@example.com", "+65 8000"),
                        new CreateBookingRequest.PaymentInput("card", "4242", "Demo User", null, null),
                        "web")));
    assertEquals("VALIDATION_ERROR", ex.code());
  }

  @Test
  void rejectsInvalidCardLast4() {
    BookingService service = service();
    ApiException ex =
        assertThrows(
            ApiException.class,
            () ->
                service.createBooking(
                    new CreateBookingRequest(
                        List.of(segment("SIN", "LHR", "2026-12-28")),
                        List.of(passenger("adult")),
                        new CreateBookingRequest.ContactInput("demo@example.com", "+65 8000"),
                        new CreateBookingRequest.PaymentInput("card", "42", "Demo User", null, null),
                        "web")));
    assertEquals("VALIDATION_ERROR", ex.code());
  }

  private BookingService service() {
    AppProperties props = new AppProperties();
    props.setServiceVersion("1.4.2");
    AppProperties.Chaos chaos = new AppProperties.Chaos();
    props.setChaos(chaos);
    return new BookingService(
        mock(BookingRepository.class),
        mock(ScheduleRepository.class),
        mock(FaresClient.class),
        mock(LoyaltyClient.class),
        new TimeCalc(),
        new FareRules(),
        new PnrGenerator(),
        props,
        mock(ChaosClient.class),
        new ChaosSupport(),
        mock(JdbcTemplate.class));
  }

  private static CreateBookingRequest.SegmentInput segment(String origin, String destination, String date) {
    return new CreateBookingRequest.SegmentInput("SX318", date, origin, destination, "economy", "value");
  }

  private static CreateBookingRequest.PassengerInput passenger(String type) {
    return new CreateBookingRequest.PassengerInput(type, "MS", "Mei", "Tan", "1990-04-12", "SM10000001");
  }
}

