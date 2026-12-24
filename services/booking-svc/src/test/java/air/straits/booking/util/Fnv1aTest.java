package air.straits.booking.util;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class Fnv1aTest {

  @Test
  void vectorsMatch() {
    assertEquals(2166136261L, Fnv1a.hash32(""));
    assertEquals(2802742022L, Fnv1a.hash32("K7Q2XZ"));
    assertEquals(31329473L, Fnv1a.hash32("SX318|2026-12-28"));
    assertEquals(3738803164L, Fnv1a.hash32("SX318|2026-12-28|value"));
  }
}

