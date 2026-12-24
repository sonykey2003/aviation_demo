package air.straits.booking.model;

public record Segment(
    String segmentId,
    String flightNo,
    String date,
    String origin,
    String destination,
    String originCity,
    String destinationCity,
    String departure,
    String arrival,
    int durationMinutes,
    String aircraft,
    String terminal,
    String cabin,
    String fareFamily,
    String fareName) {}

