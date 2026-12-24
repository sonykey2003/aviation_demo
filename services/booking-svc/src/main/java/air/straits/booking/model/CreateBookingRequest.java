package air.straits.booking.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateBookingRequest(
    @NotEmpty @Size(max = 2) List<@Valid SegmentInput> segments,
    @NotEmpty @Size(max = 9) List<@Valid PassengerInput> passengers,
    @NotNull @Valid ContactInput contact,
    @NotNull @Valid PaymentInput payment,
    @NotBlank String channel) {

  public record SegmentInput(
      @NotBlank @Pattern(regexp = "^SX\\d{1,4}$") String flightNo,
      @NotBlank @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$") String date,
      @NotBlank @Pattern(regexp = "^[A-Z]{3}$") String origin,
      @NotBlank @Pattern(regexp = "^[A-Z]{3}$") String destination,
      @NotBlank String cabin,
      @NotBlank String fareFamily) {}

  public record PassengerInput(
      @NotBlank String type,
      @NotBlank String title,
      @NotBlank String firstName,
      @NotBlank String lastName,
      @NotBlank @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$") String dateOfBirth,
      String memberId) {}

  public record ContactInput(@NotBlank @Email String email, String phone) {}

  public record PaymentInput(
      @NotBlank String method,
      @Pattern(regexp = "^\\d{4}$") String cardLast4,
      String cardholderName,
      String memberId,
      Integer milesAmount) {}
}

