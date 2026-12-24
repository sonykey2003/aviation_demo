package air.straits.booking.service;

import air.straits.booking.model.FlightStatusResponse;
import air.straits.booking.repo.ScheduleRepository;
import air.straits.booking.util.Fnv1a;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class FlightStatusService {
  private final ScheduleRepository scheduleRepository;
  private final TimeCalc timeCalc;
  private final Clock clock;

  @Autowired
  public FlightStatusService(ScheduleRepository scheduleRepository, TimeCalc timeCalc) {
    this(scheduleRepository, timeCalc, Clock.systemUTC());
  }

  FlightStatusService(ScheduleRepository scheduleRepository, TimeCalc timeCalc, Clock clock) {
    this.scheduleRepository = scheduleRepository;
    this.timeCalc = timeCalc;
    this.clock = clock;
  }

  public FlightStatusResponse statusByFlightNo(String flightNo, LocalDate date) {
    List<ScheduleRepository.ScheduleRow> rows = scheduleRepository.findByFlightNo(flightNo);
    return new FlightStatusResponse(date.toString(), buildResults(rows, date));
  }

  public FlightStatusResponse statusByRoute(String from, String to, LocalDate date) {
    List<ScheduleRepository.ScheduleRow> rows = scheduleRepository.findByRoute(from, to);
    return new FlightStatusResponse(date.toString(), buildResults(rows, date));
  }

  private List<FlightStatusResponse.FlightStatusItem> buildResults(
      List<ScheduleRepository.ScheduleRow> rows, LocalDate date) {
    List<FlightStatusResponse.FlightStatusItem> results = new ArrayList<>();
    OffsetDateTime now = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);

    for (ScheduleRepository.ScheduleRow row : rows) {
      if (!row.operatesOn(date)) {
        continue;
      }
      long h = Fnv1a.hash32(row.flightNo() + "|" + date);
      String status;
      int delay;
      if (h % 50 == 0) {
        status = "CANCELLED";
        delay = 0;
      } else if (h % 10 == 0) {
        delay = 45 + (int) (h % 76);
        status = "DELAYED";
      } else if (h % 10 == 1) {
        delay = 15 + (int) (h % 16);
        status = "DELAYED";
      } else {
        delay = 0;
        status = "ON_TIME";
      }

      OffsetDateTime scheduledDeparture =
          timeCalc.departureAt(date.toString(), row.departureTime(), row.originOffset());
      OffsetDateTime scheduledArrival =
          timeCalc.arrivalAt(
              date.toString(),
              row.departureTime(),
              row.durationMinutes(),
              row.originOffset(),
              row.destinationOffset());
      OffsetDateTime estimatedDeparture = scheduledDeparture.plusMinutes(delay);
      OffsetDateTime estimatedArrival = scheduledArrival.plusMinutes(delay);

      if (!"CANCELLED".equals(status)) {
        if (now.isBefore(estimatedDeparture.minusMinutes(45))) {
          status = delay > 0 ? "DELAYED" : "ON_TIME";
        } else if (now.isBefore(estimatedDeparture)) {
          status = "BOARDING";
        } else if (now.isBefore(estimatedArrival)) {
          status = "DEPARTED";
        } else {
          status = "LANDED";
        }
      }

      String gate = row.gatePrefix() + (1 + (h % 20));
      results.add(
          new FlightStatusResponse.FlightStatusItem(
              row.flightNo(),
              row.origin(),
              row.destination(),
              scheduledDeparture.toString(),
              scheduledArrival.toString(),
              estimatedDeparture.toString(),
              estimatedArrival.toString(),
              status,
              delay,
              row.terminal(),
              gate,
              row.aircraft()));
    }

    return results;
  }
}

