package air.straits.booking.chaos;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class ChaosConfiguration {

  @Bean
  ChaosExit chaosExit() {
    return System::exit;
  }
}

