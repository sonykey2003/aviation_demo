package air.straits.booking.model;

import java.util.List;

public record FareQuoteResponse(
    String currency,
    String origin,
    String destination,
    String cabin,
    boolean award,
    List<FareQuote> quotes) {
  public record FareQuote(
      String date,
      String flightNo,
      String fareFamily,
      double price,
      Integer milesRequired,
      int seatsLeft) {}
}

