package air.straits.booking.util;

import java.nio.charset.StandardCharsets;

public final class Fnv1a {
  private static final long OFFSET_BASIS = 0x811c9dc5L;
  private static final long PRIME = 0x01000193L;

  private Fnv1a() {}

  public static long hash32(String value) {
    long hash = OFFSET_BASIS;
    byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
    for (byte b : bytes) {
      hash ^= (b & 0xFFL);
      hash = (hash * PRIME) & 0xffffffffL;
    }
    return hash;
  }
}

