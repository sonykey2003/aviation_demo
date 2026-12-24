package air.straits.booking.repo;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ScheduleRepository {
  private final JdbcTemplate jdbcTemplate;

  public ScheduleRepository(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public List<ScheduleRow> findByRoute(String origin, String destination) {
    return jdbcTemplate.query(
        """
        SELECT fs.flight_no, fs.origin, fs.destination, fs.departure_time, fs.duration_minutes, fs.aircraft,
               fs.days_of_week, fs.terminal, fs.gate_prefix,
               ao.utc_offset AS origin_offset, ad.utc_offset AS destination_offset,
               ao.city AS origin_city, ad.city AS destination_city
        FROM dbo.flight_schedules fs
        JOIN dbo.airports ao ON ao.code = fs.origin
        JOIN dbo.airports ad ON ad.code = fs.destination
        WHERE fs.origin = ? AND fs.destination = ?
        ORDER BY fs.flight_no
        """,
        (rs, rowNum) ->
            new ScheduleRow(
                rs.getString("flight_no"),
                rs.getString("origin"),
                rs.getString("destination"),
                rs.getString("departure_time"),
                rs.getInt("duration_minutes"),
                rs.getString("aircraft"),
                rs.getString("days_of_week"),
                rs.getString("terminal"),
                rs.getString("gate_prefix"),
                rs.getString("origin_offset"),
                rs.getString("destination_offset"),
                rs.getString("origin_city"),
                rs.getString("destination_city")),
        origin,
        destination);
  }

  public List<ScheduleRow> findByFlightNo(String flightNo) {
    return jdbcTemplate.query(
        """
        SELECT fs.flight_no, fs.origin, fs.destination, fs.departure_time, fs.duration_minutes, fs.aircraft,
               fs.days_of_week, fs.terminal, fs.gate_prefix,
               ao.utc_offset AS origin_offset, ad.utc_offset AS destination_offset,
               ao.city AS origin_city, ad.city AS destination_city
        FROM dbo.flight_schedules fs
        JOIN dbo.airports ao ON ao.code = fs.origin
        JOIN dbo.airports ad ON ad.code = fs.destination
        WHERE fs.flight_no = ?
        """,
        (rs, rowNum) ->
            new ScheduleRow(
                rs.getString("flight_no"),
                rs.getString("origin"),
                rs.getString("destination"),
                rs.getString("departure_time"),
                rs.getInt("duration_minutes"),
                rs.getString("aircraft"),
                rs.getString("days_of_week"),
                rs.getString("terminal"),
                rs.getString("gate_prefix"),
                rs.getString("origin_offset"),
                rs.getString("destination_offset"),
                rs.getString("origin_city"),
                rs.getString("destination_city")),
        flightNo);
  }

  public ScheduleRow getSchedule(String flightNo) {
    List<ScheduleRow> rows = findByFlightNo(flightNo);
    if (rows.isEmpty()) {
      return null;
    }
    return rows.getFirst();
  }

  public List<ScheduleRow> findByFlightNos(List<String> flightNos) {
    if (flightNos == null || flightNos.isEmpty()) {
      return List.of();
    }
    String placeholders = String.join(",", flightNos.stream().map(ignored -> "?").toList());
    String sql =
        """
        SELECT fs.flight_no, fs.origin, fs.destination, fs.departure_time, fs.duration_minutes, fs.aircraft,
               fs.days_of_week, fs.terminal, fs.gate_prefix,
               ao.utc_offset AS origin_offset, ad.utc_offset AS destination_offset,
               ao.city AS origin_city, ad.city AS destination_city
        FROM dbo.flight_schedules fs
        JOIN dbo.airports ao ON ao.code = fs.origin
        JOIN dbo.airports ad ON ad.code = fs.destination
        WHERE fs.flight_no IN (%s)
        """.formatted(placeholders);

    return jdbcTemplate.query(
        sql,
        (rs, rowNum) ->
            new ScheduleRow(
                rs.getString("flight_no"),
                rs.getString("origin"),
                rs.getString("destination"),
                rs.getString("departure_time"),
                rs.getInt("duration_minutes"),
                rs.getString("aircraft"),
                rs.getString("days_of_week"),
                rs.getString("terminal"),
                rs.getString("gate_prefix"),
                rs.getString("origin_offset"),
                rs.getString("destination_offset"),
                rs.getString("origin_city"),
                rs.getString("destination_city")),
        flightNos.toArray());
  }

  public record ScheduleRow(
      String flightNo,
      String origin,
      String destination,
      String departureTime,
      int durationMinutes,
      String aircraft,
      String daysOfWeek,
      String terminal,
      String gatePrefix,
      String originOffset,
      String destinationOffset,
      String originCity,
      String destinationCity) {
    public boolean operatesOn(LocalDate date) {
      DayOfWeek day = date.getDayOfWeek();
      int iso = day.getValue();
      return daysOfWeek != null && daysOfWeek.contains(Integer.toString(iso));
    }
  }
}

