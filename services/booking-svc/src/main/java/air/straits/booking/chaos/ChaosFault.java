package air.straits.booking.chaos;

import java.time.Instant;
import java.util.Map;

public record ChaosFault(
    String scenario, String flagKey, boolean enabled, Map<String, Object> params, Instant activeSince) {}

