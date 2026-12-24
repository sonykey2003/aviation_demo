package air.straits.booking.config;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class HttpClientsConfig {

  @Bean
  @Qualifier("faresRestClient")
  RestClient faresRestClient(AppProperties properties) {
    return baseClient(properties.getLegacyFaresUrl(), Duration.ofSeconds(3));
  }

  @Bean
  @Qualifier("loyaltyRestClient")
  RestClient loyaltyRestClient(AppProperties properties) {
    return baseClient(properties.getLoyaltySvcUrl(), Duration.ofSeconds(3));
  }

  @Bean
  @Qualifier("chaosRestClient")
  RestClient chaosRestClient(AppProperties properties) {
    return baseClient(properties.getChaos().getControlUrl(), Duration.ofSeconds(1));
  }

  private RestClient baseClient(String baseUrl, Duration readTimeout) {
    HttpClient httpClient =
        HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
    JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
    requestFactory.setReadTimeout(readTimeout);
    return RestClient.builder().baseUrl(baseUrl).requestFactory(requestFactory).build();
  }
}

