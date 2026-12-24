package air.straits.booking.web;

import air.straits.booking.config.AppProperties;
import air.straits.booking.model.BookingsResponse;
import air.straits.booking.model.CheckinRequest;
import air.straits.booking.model.Passenger;
import air.straits.booking.model.SeedRequest;
import air.straits.booking.model.UpgradeCabinRequest;
import air.straits.booking.service.BookingService;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
public class InternalController {
  private final BookingService bookingService;
  private final AppProperties properties;

  public InternalController(BookingService bookingService, AppProperties properties) {
    this.bookingService = bookingService;
    this.properties = properties;
  }

  @GetMapping("/internal/bookings")
  public BookingsResponse byMember(@RequestParam("memberId") String memberId) {
    return new BookingsResponse(bookingService.getByMember(memberId));
  }

  @PostMapping("/internal/bookings/{pnr}/passengers/{passengerId}/checkin")
  public Passenger checkin(
      @PathVariable String pnr,
      @PathVariable String passengerId,
      @Valid @RequestBody CheckinRequest request) {
    return bookingService.checkInPassenger(pnr, passengerId, request);
  }

  @PatchMapping("/internal/bookings/{pnr}/cabin")
  public air.straits.booking.model.Booking upgrade(
      @PathVariable String pnr, @Valid @RequestBody UpgradeCabinRequest request) {
    return bookingService.upgradeCabin(pnr, request);
  }

  @PostMapping("/internal/admin/seed")
  public Map<String, Integer> seed(
      @RequestHeader(name = "X-Admin-Token", required = false) String token,
      @RequestBody SeedRequest request) {
    requireAdminToken(token);
    return bookingService.seed(request);
  }

  private void requireAdminToken(String token) {
    String configured = properties.getInternalAdminToken();
    if (configured == null || configured.isBlank()) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE, "ADMIN_TOKEN_NOT_CONFIGURED", "Internal admin token is not configured");
    }
    if (token == null || token.isBlank()) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Missing admin token");
    }
    byte[] expected = configured.getBytes(StandardCharsets.UTF_8);
    byte[] actual = token.getBytes(StandardCharsets.UTF_8);
    if (expected.length != actual.length || !MessageDigest.isEqual(expected, actual)) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Invalid admin token");
    }
  }
}

