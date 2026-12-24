package air.straits.booking.db;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class DatabaseBootstrap {
  private static final Logger LOG = LoggerFactory.getLogger(DatabaseBootstrap.class);

  private DatabaseBootstrap() {}

  public static void ensureDatabase() {
    String host = env("MSSQL_HOST", "mssql");
    String port = env("MSSQL_PORT", "1433");
    String user = env("MSSQL_USER", "sa");
    String password = requiredEnv("MSSQL_PASSWORD");
    String database = env("MSSQL_DATABASE", "straits_booking");
    String url =
        "jdbc:sqlserver://%s:%s;databaseName=master;encrypt=true;trustServerCertificate=true"
            .formatted(host, port);

    Instant deadline = Instant.now().plus(Duration.ofSeconds(180));
    while (true) {
      try (Connection conn = DriverManager.getConnection(url, user, password);
          PreparedStatement ps =
              conn.prepareStatement(
                  "IF DB_ID(N'" + database.replace("'", "''") + "') IS NULL CREATE DATABASE "
                      + database)) {
        ps.execute();
        return;
      } catch (SQLException ex) {
        if (Instant.now().isAfter(deadline)) {
          throw new IllegalStateException("Timed out creating/accessing MSSQL database", ex);
        }
        LOG.info("Waiting for MSSQL bootstrap: {}", ex.getMessage());
        sleep(5000);
      }
    }
  }

  private static String env(String key, String fallback) {
    String value = System.getenv(key);
    return value == null || value.isBlank() ? fallback : value;
  }

  private static String requiredEnv(String key) {
    String value = System.getenv(key);
    if (value == null || value.isBlank()) {
      throw new IllegalStateException(key + " must be set");
    }
    return value;
  }

  private static void sleep(long millis) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException ignored) {
      Thread.currentThread().interrupt();
    }
  }
}

