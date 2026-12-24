package air.straits.booking.model;

import jakarta.validation.constraints.NotBlank;

public record CheckinRequest(@NotBlank String seat) {}

