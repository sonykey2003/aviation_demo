package air.straits.booking.chaos;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ChaosSupportTest {
  @Test
  void probabilityEdges() {
    ChaosSupport support = new ChaosSupport();
    assertFalse(support.shouldInject(0.0));
    assertTrue(support.shouldInject(1.0));
  }

  @Test
  void freshnessCheck() {
    ChaosSupport support = new ChaosSupport();
    ChaosFlagsSnapshot fresh =
        new ChaosFlagsSnapshot(
            "booking-svc",
            1,
            Instant.now(),
            Map.of("slowSql", new ChaosFault("booking-slow-sql", "slowSql", true, Map.of(), Instant.now())));
    assertTrue(support.isFresh(fresh, java.time.Duration.ofSeconds(30)));
    assertFalse(support.isFresh(fresh, java.time.Duration.ZERO));
  }
}

