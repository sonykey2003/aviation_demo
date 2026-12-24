package air.straits.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import air.straits.booking.repo.ScheduleRepository;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

class TimeCalcTest {

  @Test
  void computesArrivalAcrossTimezone() {
    TimeCalc calc = new TimeCalc();
    OffsetDateTime arrival = calc.arrivalAt("2026-12-28", "23:35", 880, "+08:00", "+00:00");
    assertEquals("2026-12-29T06:15Z", arrival.toString());
  }

  @Test
  void supportsOperatingDayCheck() {
    ScheduleRepository.ScheduleRow row =
        new ScheduleRepository.ScheduleRow(
            "SX285",
            "SIN",
            "AKL",
            "19:40",
            610,
            "Boeing 787-10",
            "135",
            "3",
            "A",
            "+08:00",
            "+13:00",
            "Singapore",
            "Auckland");
    assertTrue(row.operatesOn(LocalDate.of(2026, 12, 28))); // Monday
    assertFalse(row.operatesOn(LocalDate.of(2026, 12, 29))); // Tuesday
  }
}

