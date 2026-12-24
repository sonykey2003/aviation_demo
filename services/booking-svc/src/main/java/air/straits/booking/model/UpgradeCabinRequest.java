package air.straits.booking.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UpgradeCabinRequest(
    @NotBlank @Pattern(regexp = "^(economy|premium_economy|business|first)$") String cabin) {}

