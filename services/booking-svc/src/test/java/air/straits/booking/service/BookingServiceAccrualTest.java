package air.straits.booking.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import air.straits.booking.chaos.ChaosClient;
import air.straits.booking.chaos.ChaosSupport;
import air.straits.booking.client.FaresClient;
import air.straits.booking.client.LoyaltyClient;
import air.straits.booking.config.AppProperties;
import air.straits.booking.model.Booking;
import air.straits.booking.model.CreateBookingRequest;
import air.straits.booking.model.FareQuoteResponse;
import air.straits.booking.model.Passenger;
import air.straits.booking.model.Segment;
import air.straits.booking.repo.BookingRepository;
import air.straits.booking.repo.ScheduleRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class BookingServiceAccrualTest {
  @Test
  void skipsInfantsWhenPostingAccruals() {
    BookingRepository bookingRepository = mock(BookingRepository.class);
    ScheduleRepository scheduleRepository = mock(ScheduleRepository.class);
    FaresClient faresClient = mock(FaresClient.class);
    LoyaltyClient loyaltyClient = mock(LoyaltyClient.class);
    PnrGenerator pnrGenerator = mock(PnrGenerator.class);
    ChaosClient chaosClient = mock(ChaosClient.class);

    when(chaosClient.fault(any())).thenReturn(Optional.empty());
    when(bookingRepository.findByPnr("Q4M8ZT"))
        .thenReturn(
            Optional.empty(),
            Optional.of(
                new Booking(
                    "Q4M8ZT",
                    "CONFIRMED",
                    List.of(
                        new Segment(
                            "S1",
                            "SX318",
                            "2026-12-28",
                            "SIN",
                            "LHR",
                            "Singapore",
                            "London",
                            "2026-12-28T23:35:00+08:00",
                            "2026-12-29T06:15:00+00:00",
                            880,
                            "Airbus A350-900",
                            "3",
                            "economy",
                            "value",
                            "Economy Value")),
                    List.of(
                        new Passenger("P1", "adult", "MS", "Mei", "Tan", "SM10000001", null, false),
                        new Passenger("P2", "infant", "INF", "Baby", "Tan", "SMINFANT1", null, false)),
                    new Booking.Contact("mei.tan@example.com", "+65 8000 0001"),
                    new Booking.Payment("card", "4242", null, null),
                    1936.00,
                    "SGD",
                    0,
                    3520,
                    "web",
                    "1.4.2",
                    "2026-12-24T00:00:00Z")));
    when(pnrGenerator.nextPnr()).thenReturn("Q4M8ZT");
    when(scheduleRepository.getSchedule("SX318"))
        .thenReturn(
            new ScheduleRepository.ScheduleRow(
                "SX318",
                "SIN",
                "LHR",
                "23:35",
                880,
                "Airbus A350-900",
                "1,2,3,4,5,6,7",
                "3",
                "B",
                "+08:00",
                "+00:00",
                "Singapore",
                "London"));
    when(faresClient.quote(eq("SIN"), eq("LHR"), eq("economy"), eq(false), any(), any()))
        .thenReturn(
            new FareQuoteResponse(
                "SGD",
                "SIN",
                "LHR",
                "economy",
                false,
                List.of(new FareQuoteResponse.FareQuote("2026-12-28", "SX318", "value", 1760.0, null, 8))));

    BookingService service =
        new BookingService(
            bookingRepository,
            scheduleRepository,
            faresClient,
            loyaltyClient,
            new TimeCalc(),
            new FareRules(),
            pnrGenerator,
            props(),
            chaosClient,
            new ChaosSupport(),
            mock(JdbcTemplate.class));

    service.createBooking(
        new CreateBookingRequest(
            List.of(
                new CreateBookingRequest.SegmentInput(
                    "SX318", "2026-12-28", "SIN", "LHR", "economy", "value")),
            List.of(
                new CreateBookingRequest.PassengerInput(
                    "adult", "MS", "Mei", "Tan", "1990-04-12", "SM10000001"),
                new CreateBookingRequest.PassengerInput(
                    "infant", "INF", "Baby", "Tan", "2025-01-01", "SMINFANT1")),
            new CreateBookingRequest.ContactInput("mei.tan@example.com", "+65 8000 0001"),
            new CreateBookingRequest.PaymentInput("card", "4242", "Mei Tan", null, null),
            "web"));

    verify(loyaltyClient, times(1))
        .accrue("SM10000001", "Q4M8ZT", "SX318", "SIN", "LHR", "economy", "value", 3520);
    verify(loyaltyClient, never())
        .accrue(
            eq("SMINFANT1"),
            eq("Q4M8ZT"),
            eq("SX318"),
            eq("SIN"),
            eq("LHR"),
            eq("economy"),
            eq("value"),
            eq(3520));
  }

  private static AppProperties props() {
    AppProperties props = new AppProperties();
    props.setServiceVersion("1.4.2");
    props.setServiceName("booking-svc");
    props.setDeploymentEnvironment("non-prod");
    AppProperties.Chaos chaos = new AppProperties.Chaos();
    chaos.setPollIntervalMs(5000L);
    chaos.setStaleAfterMs(15000L);
    props.setChaos(chaos);
    return props;
  }
}
