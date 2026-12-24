package air.straits.booking.web;

import air.straits.booking.model.Booking;
import air.straits.booking.model.CreateBookingRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
public class BookingController {
  private final air.straits.booking.service.BookingService bookingService;

  public BookingController(air.straits.booking.service.BookingService bookingService) {
    this.bookingService = bookingService;
  }

  @PostMapping("/api/bookings")
  @ResponseStatus(HttpStatus.CREATED)
  public Booking create(@Valid @RequestBody CreateBookingRequest request) {
    return bookingService.createBooking(request);
  }

  @GetMapping("/api/bookings/{pnr}")
  public Booking getBooking(@PathVariable("pnr") String pnr, @RequestParam(name = "lastName", required = false) String lastName) {
    if (lastName == null || lastName.isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "lastName is required");
    }
    return bookingService.getBooking(pnr, lastName);
  }
}

