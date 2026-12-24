package air.straits.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

import air.straits.booking.repo.ScheduleRepository;
import air.straits.booking.util.Fnv1a;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.function.LongPredicate;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

class FlightStatusServiceTest {
  private static final LocalDate DATE = LocalDate.of(2026, 12, 24);

  @Test
  void cancelledBranch() {
    assertStatus("CANCELLED", findFlightNo(hash -> hash % 50 == 0), Instant.parse("2026-12-24T00:00:00Z"));
  }

  @Test
  void onTimeBranch() {
    assertStatus("ON_TIME", findFlightNo(hash -> hash % 10 > 1), Instant.parse("2026-12-23T00:00:00Z"));
  }

  @Test
  void delayedBranch() {
    assertStatus("DELAYED", findFlightNo(hash -> hash % 10 == 0), Instant.parse("2026-12-23T00:00:00Z"));
  }

  @Test
  void boardingBranch() {
    assertStatus("BOARDING", findFlightNo(hash -> hash % 10 > 1), Instant.parse("2026-12-24T01:20:00Z"));
  }

  @Test
  void departedBranch() {
    assertStatus("DEPARTED", findFlightNo(hash -> hash % 10 > 1), Instant.parse("2026-12-24T03:00:00Z"));
  }

  @Test
  void landedBranch() {
    assertStatus("LANDED", findFlightNo(hash -> hash % 10 > 1), Instant.parse("2026-12-24T06:30:00Z"));
  }

  private void assertStatus(String expected, String flightNo, Instant now) {
    ScheduleRepository scheduleRepository = Mockito.mock(ScheduleRepository.class);
    ScheduleRepository.ScheduleRow row =
        new ScheduleRepository.ScheduleRow(
            flightNo,
            "SIN",
            "BKK",
            "10:00",
            120,
            "Boeing 737-8",
            "1234567",
            "3",
            "B",
            "+08:00",
            "+08:00",
            "Singapore",
            "Bangkok");
    when(scheduleRepository.findByFlightNo(flightNo)).thenReturn(List.of(row));

    FlightStatusService service =
        new FlightStatusService(scheduleRepository, new TimeCalc(), Clock.fixed(now, ZoneOffset.UTC));
    var response = service.statusByFlightNo(flightNo, DATE);
    assertEquals(expected, response.results().getFirst().status());
  }

  private static String findFlightNo(LongPredicate predicate) {
    for (int i = 1; i < 10_000; i++) {
      String flightNo = "SX" + i;
      long h = Fnv1a.hash32(flightNo + "|" + DATE);
      if (predicate.test(h)) {
        return flightNo;
      }
    }
    throw new IllegalStateException("No flight number found for test predicate");
  }
}

