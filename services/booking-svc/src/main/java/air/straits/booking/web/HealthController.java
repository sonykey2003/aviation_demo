package air.straits.booking.web;

import air.straits.booking.chaos.ChaosClient;
import air.straits.booking.config.AppProperties;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
  private final AppProperties properties;
  private final ChaosClient chaosClient;
  private final JdbcTemplate jdbcTemplate;
  private final Instant startedAt = Instant.now();

  public HealthController(AppProperties properties, ChaosClient chaosClient, JdbcTemplate jdbcTemplate) {
    this.properties = properties;
    this.chaosClient = chaosClient;
    this.jdbcTemplate = jdbcTemplate;
  }

  @GetMapping("/healthz")
  public Map<String, Object> health() {
    String db = "ok";
    String status = "ok";
    try {
      jdbcTemplate.queryForObject("SELECT 1", Integer.class);
    } catch (Exception ex) {
      db = "degraded";
      status = "degraded";
    }

    Map<String, Object> details = new LinkedHashMap<>();
    details.put("db", db);
    return Map.of(
        "service",
        properties.getServiceName(),
        "version",
        properties.getServiceVersion(),
        "status",
        status,
        "environment",
        properties.getDeploymentEnvironment(),
        "activeFaults",
        chaosClient.activeFaults(),
        "time",
        Instant.now().toString(),
        "uptimeSeconds",
        Instant.now().getEpochSecond() - startedAt.getEpochSecond(),
        "details",
        details);
  }
}

