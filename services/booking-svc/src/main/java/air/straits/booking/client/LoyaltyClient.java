package air.straits.booking.client;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class LoyaltyClient {
  private static final Logger LOG = LoggerFactory.getLogger(LoyaltyClient.class);
  private final RestClient restClient;

  public LoyaltyClient(@Qualifier("loyaltyRestClient") RestClient loyaltyRestClient) {
    this.restClient = loyaltyRestClient;
  }

  public void accrue(
      String memberId,
      String pnr,
      String flightNo,
      String origin,
      String destination,
      String cabin,
      String fareFamily,
      int miles) {
    try {
      Map<String, Object> payload =
          Map.of(
              "memberId",
              memberId,
              "pnr",
              pnr,
              "flightNo",
              flightNo,
              "origin",
              origin,
              "destination",
              destination,
              "cabin",
              cabin,
              "fareFamily",
              fareFamily,
              "miles",
              miles);
      restClient.post().uri("/internal/loyalty/accruals").body(payload).retrieve().toBodilessEntity();
    } catch (Exception ex) {
      LOG.warn("Failed to post loyalty accrual for member {} pnr {}: {}", memberId, pnr, ex.getMessage());
    }
  }
}

