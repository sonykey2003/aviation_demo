package air.straits.booking.model;

import java.util.List;

public record FareQuoteRequest(
    String origin,
    String destination,
    String cabin,
    boolean award,
    List<String> dates,
    List<String> flightNos) {}

