package air.straits.booking.service;

import java.security.SecureRandom;
import org.springframework.stereotype.Component;

@Component
public class PnrGenerator {
  private static final char[] ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
  private final SecureRandom random = new SecureRandom();

  public String nextPnr() {
    char[] pnr = new char[6];
    for (int i = 0; i < pnr.length; i++) {
      pnr[i] = ALPHABET[random.nextInt(ALPHABET.length)];
    }
    return new String(pnr);
  }
}

