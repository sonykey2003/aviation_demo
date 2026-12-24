package air.straits.booking.service;

import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class FareRules {
  private static final Map<String, String> CABIN_NAMES =
      Map.of(
          "economy", "Economy",
          "premium_economy", "Premium Economy",
          "business", "Business",
          "first", "First");

  private static final Map<String, String> FAMILY_NAMES =
      Map.of(
          "lite", "Lite",
          "value", "Value",
          "standard", "Standard",
          "flexi", "Flexi",
          "saver", "Saver",
          "advantage", "Advantage");

  public String fareName(String cabin, String fareFamily) {
    return "%s %s".formatted(cabinName(cabin), FAMILY_NAMES.getOrDefault(fareFamily, fareFamily));
  }

  public String cabinName(String cabin) {
    return CABIN_NAMES.getOrDefault(cabin, cabin);
  }

  public boolean refundable(String fareFamily) {
    return !"lite".equals(fareFamily) && !"value".equals(fareFamily);
  }

  public Double changeFee(String fareFamily) {
    return switch (fareFamily) {
      case "lite" -> null;
      case "value" -> 150.0;
      case "standard" -> 75.0;
      case "flexi" -> 0.0;
      case "saver" -> 50.0;
      case "advantage" -> 25.0;
      default -> null;
    };
  }

  public int baggageKg(String cabin, String fareFamily) {
    if ("lite".equals(fareFamily) && "economy".equals(cabin)) {
      return 20;
    }
    return switch (cabin) {
      case "economy" -> 25;
      case "premium_economy" -> 35;
      case "business" -> 40;
      case "first" -> 50;
      default -> 25;
    };
  }

  public int milesEarned(String cabin, String fareFamily, int durationMinutes) {
    if ("saver".equals(fareFamily) || "advantage".equals(fareFamily)) {
      return 0;
    }
    double factor =
        switch (cabin + ":" + fareFamily) {
          case "economy:lite" -> 0.25;
          case "economy:value" -> 0.5;
          case "economy:standard" -> 0.75;
          case "economy:flexi" -> 1.0;
          case "premium_economy:standard" -> 1.1;
          case "premium_economy:flexi" -> 1.25;
          case "business:standard" -> 1.25;
          case "business:flexi" -> 1.5;
          case "first:standard" -> 1.5;
          case "first:flexi" -> 1.75;
          default -> 0.5;
        };
    return (int) Math.round(durationMinutes * 8.0 * factor);
  }
}

