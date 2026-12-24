package air.straits.booking.chaos;

import java.time.Instant;
import java.util.Map;

public record ChaosFlagsSnapshot(
    String service, long revision, Instant generatedAt, Map<String, ChaosFault> faults) {}

