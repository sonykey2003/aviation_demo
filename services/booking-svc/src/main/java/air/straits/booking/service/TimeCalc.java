package air.straits.booking.service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import org.springframework.stereotype.Component;

@Component
public class TimeCalc {
  private static final DateTimeFormatter DEPARTURE_FMT = DateTimeFormatter.ofPattern("HH:mm");

  public OffsetDateTime departureAt(String date, String localDeparture, String utcOffset) {
    LocalDate d = LocalDate.parse(date);
    LocalTime t = LocalTime.parse(localDeparture, DEPARTURE_FMT);
    return OffsetDateTime.of(d, t, ZoneOffset.of(utcOffset));
  }

  public OffsetDateTime arrivalAt(
      String date, String localDeparture, int durationMinutes, String originOffset, String destOffset) {
    OffsetDateTime departure = departureAt(date, localDeparture, originOffset);
    return departure.plusMinutes(durationMinutes).withOffsetSameInstant(ZoneOffset.of(destOffset));
  }
}

