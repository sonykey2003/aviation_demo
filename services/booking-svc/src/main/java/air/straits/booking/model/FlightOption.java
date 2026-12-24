package air.straits.booking.model;

import java.util.List;

public record FlightOption(
    String flightId,
    String flightNo,
    String origin,
    String destination,
    String departure,
    String arrival,
    int durationMinutes,
    int stops,
    String aircraft,
    String terminal,
    List<Fare> fares) {}

