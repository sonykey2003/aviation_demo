package air.straits.booking.repo;

import air.straits.booking.model.Airport;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AirportRepository {
  private final JdbcTemplate jdbcTemplate;

  public AirportRepository(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public List<Airport> findAll(String query) {
    if (query == null || query.isBlank()) {
      return jdbcTemplate.query(
          """
              SELECT code, name, city, country, region, utc_offset, is_hub
              FROM dbo.airports
              ORDER BY CASE WHEN is_hub = 1 THEN 0 ELSE 1 END, city, code
              """,
          (rs, rowNum) ->
              new Airport(
                  rs.getString("code"),
                  rs.getString("name"),
                  rs.getString("city"),
                  rs.getString("country"),
                  rs.getString("region"),
                  rs.getString("utc_offset"),
                  rs.getBoolean("is_hub")));
    }

    String like = "%" + query.trim() + "%";
    return jdbcTemplate.query(
        """
            SELECT code, name, city, country, region, utc_offset, is_hub
            FROM dbo.airports
            WHERE code LIKE ? OR city LIKE ? OR name LIKE ?
            ORDER BY CASE WHEN is_hub = 1 THEN 0 ELSE 1 END, city, code
            """,
        (rs, rowNum) ->
            new Airport(
                rs.getString("code"),
                rs.getString("name"),
                rs.getString("city"),
                rs.getString("country"),
                rs.getString("region"),
                rs.getString("utc_offset"),
                rs.getBoolean("is_hub")),
        like,
        like,
        like);
  }

  public Airport getByCode(String code) {
    return jdbcTemplate.queryForObject(
        "SELECT code, name, city, country, region, utc_offset, is_hub FROM dbo.airports WHERE code = ?",
        (rs, rowNum) ->
            new Airport(
                rs.getString("code"),
                rs.getString("name"),
                rs.getString("city"),
                rs.getString("country"),
                rs.getString("region"),
                rs.getString("utc_offset"),
                rs.getBoolean("is_hub")),
        code);
  }
}

