package air.straits.booking.client;

import air.straits.booking.model.FareQuoteRequest;
import air.straits.booking.model.FareQuoteResponse;
import air.straits.booking.web.ApiException;
import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class FaresClient {
  private final RestClient restClient;

  public FaresClient(@Qualifier("faresRestClient") RestClient faresRestClient) {
    this.restClient = faresRestClient;
  }

  public FareQuoteResponse quote(
      String origin,
      String destination,
      String cabin,
      boolean award,
      List<String> dates,
      List<String> flightNos) {
    try {
      FareQuoteRequest request = new FareQuoteRequest(origin, destination, cabin, award, dates, flightNos);
      FareQuoteResponse response =
          restClient.post().uri("/internal/fares/quote").body(request).retrieve().body(FareQuoteResponse.class);
      if (response == null) {
        throw new ApiException(
            HttpStatus.BAD_GATEWAY,
            "UPSTREAM_ERROR",
            "legacy-fares returned an empty response",
            null,
            java.util.Map.of("upstream", "legacy-fares"));
      }
      return response;
    } catch (RestClientException ex) {
      throw new ApiException(
          HttpStatus.BAD_GATEWAY,
          "UPSTREAM_ERROR",
          "legacy-fares request failed",
          null,
          java.util.Map.of("upstream", "legacy-fares"));
    }
  }
}

