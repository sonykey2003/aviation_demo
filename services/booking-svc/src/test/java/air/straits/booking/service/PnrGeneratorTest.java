package air.straits.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

class PnrGeneratorTest {
  @Test
  void generatesValidPnrAlphabetAndLength() {
    PnrGenerator generator = new PnrGenerator();
    String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    Set<String> seen = new HashSet<>();
    for (int i = 0; i < 1000; i++) {
      String pnr = generator.nextPnr();
      assertEquals(6, pnr.length());
      assertTrue(pnr.chars().allMatch(ch -> alphabet.indexOf(ch) >= 0));
      seen.add(pnr);
    }
    assertTrue(seen.size() > 990);
  }
}

