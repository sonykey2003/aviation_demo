package air.straits.booking.model;

import java.util.List;

public record FlightStatusResponse(String date, List<FlightStatusItem> results) {
  public record FlightStatusItem(
      String flightNo,
      String origin,
      String destination,
      String scheduledDeparture,
      String scheduledArrival,
      String estimatedDeparture,
      String estimatedArrival,
      String status,
      int delayMinutes,
      String terminal,
      String gate,
      String aircraft) {}
}

