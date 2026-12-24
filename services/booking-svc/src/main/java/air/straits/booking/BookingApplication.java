package air.straits.booking;

import air.straits.booking.config.AppProperties;
import air.straits.booking.db.DatabaseBootstrap;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(AppProperties.class)
public class BookingApplication {

  public static void main(String[] args) {
    DatabaseBootstrap.ensureDatabase();
    SpringApplication.run(BookingApplication.class, args);
  }
}

