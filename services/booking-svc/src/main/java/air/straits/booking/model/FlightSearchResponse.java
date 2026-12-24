package air.straits.booking.model;

import java.util.List;

public record FlightSearchResponse(
    SearchQuery query, String currency, List<DateStripEntry> dateStrip, List<FlightOption> flights) {

  public record SearchQuery(
      String from, String to, String date, String cabin, Passengers passengers, boolean redeem) {}

  public record Passengers(int adults, int children, int infants) {}

  public record DateStripEntry(
      String date, Double lowestPrice, Integer lowestMiles, boolean available) {}
}

