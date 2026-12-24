package air.straits.booking.web;

import air.straits.booking.model.FlightSearchResponse;
import air.straits.booking.model.FlightStatusResponse;
import air.straits.booking.service.FlightSearchService;
import air.straits.booking.service.FlightStatusService;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
public class FlightController {
  private static final ZoneId SINGAPORE = ZoneId.of("Asia/Singapore");
  private final FlightSearchService flightSearchService;
  private final FlightStatusService flightStatusService;

  public FlightController(
      FlightSearchService flightSearchService, FlightStatusService flightStatusService) {
    this.flightSearchService = flightSearchService;
    this.flightStatusService = flightStatusService;
  }

  @GetMapping("/api/flights/search")
  public FlightSearchResponse search(
      @RequestParam("from") @Pattern(regexp = "^[A-Z]{3}$") String from,
      @RequestParam("to") @Pattern(regexp = "^[A-Z]{3}$") String to,
      @RequestParam("date") @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$") String date,
      @RequestParam(name = "cabin", defaultValue = "economy")
          @Pattern(regexp = "^(economy|premium_economy|business|first)$") String cabin,
      @RequestParam(name = "adults", defaultValue = "1") int adults,
      @RequestParam(name = "children", defaultValue = "0") int children,
      @RequestParam(name = "infants", defaultValue = "0") int infants,
      @RequestParam(name = "redeem", defaultValue = "false") boolean redeem) {
    if (from.equals(to)) {
      throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "from and to must differ");
    }
    if (adults < 1 || adults > 9 || children < 0 || infants < 0 || children > 8 || adults + children > 9 || infants > adults) {
      throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "invalid passenger counts");
    }
    return flightSearchService.search(from, to, LocalDate.parse(date), cabin, adults, children, infants, redeem);
  }

  @GetMapping("/api/flights/status")
  public FlightStatusResponse status(
      @RequestParam(name = "flightNo", required = false) String flightNo,
      @RequestParam(name = "from", required = false) String from,
      @RequestParam(name = "to", required = false) String to,
      @RequestParam(name = "date", required = false) String date) {
    LocalDate effectiveDate =
        date == null || date.isBlank() ? LocalDate.now(SINGAPORE) : LocalDate.parse(date);
    if (flightNo != null && !flightNo.isBlank()) {
      return flightStatusService.statusByFlightNo(flightNo, effectiveDate);
    }
    if (from != null && to != null) {
      return flightStatusService.statusByRoute(from, to, effectiveDate);
    }
    throw new ApiException(
        org.springframework.http.HttpStatus.BAD_REQUEST,
        "VALIDATION_ERROR",
        "flightNo or from+to is required");
  }
}

