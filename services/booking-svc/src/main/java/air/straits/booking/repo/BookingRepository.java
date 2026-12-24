package air.straits.booking.repo;

import air.straits.booking.model.Booking;
import air.straits.booking.model.Passenger;
import air.straits.booking.model.Segment;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class BookingRepository {
  private final JdbcTemplate jdbcTemplate;

  public BookingRepository(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<Booking> findByPnrForLastName(String pnr, String lastName) {
    Integer matched =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(1) FROM dbo.booking_passengers
            WHERE pnr = ? AND UPPER(last_name) = UPPER(?)
            """,
            Integer.class,
            pnr,
            lastName);
    if (matched == null || matched == 0) {
      return Optional.empty();
    }
    return findByPnr(pnr);
  }

  public Optional<Booking> findByPnr(String pnr) {
    List<BookingHeader> headers =
        jdbcTemplate.query(
            """
            SELECT pnr, status, total_price, currency, miles_used, miles_earned, payment_method, card_last4,
                   payment_member_id, contact_email, contact_phone, channel, service_version, created_at
            FROM dbo.bookings WHERE pnr = ?
            """,
            (rs, rowNum) ->
                new BookingHeader(
                    rs.getString("pnr"),
                    rs.getString("status"),
                    rs.getBigDecimal("total_price"),
                    rs.getString("currency"),
                    rs.getInt("miles_used"),
                    rs.getInt("miles_earned"),
                    rs.getString("payment_method"),
                    rs.getString("card_last4"),
                    rs.getString("payment_member_id"),
                    rs.getString("contact_email"),
                    rs.getString("contact_phone"),
                    rs.getString("channel"),
                    rs.getString("service_version"),
                    rs.getTimestamp("created_at").toInstant()),
            pnr);
    if (headers.isEmpty()) {
      return Optional.empty();
    }

    BookingHeader header = headers.getFirst();
    List<Segment> segments = loadSegments(pnr);
    List<Passenger> passengers = loadPassengers(pnr);
    Booking.Payment payment =
        new Booking.Payment(
            header.paymentMethod(),
            header.cardLast4(),
            header.paymentMemberId(),
            "miles".equals(header.paymentMethod()) ? header.milesUsed() : null);
    Booking booking =
        new Booking(
            header.pnr(),
            header.status(),
            segments,
            passengers,
            new Booking.Contact(header.contactEmail(), header.contactPhone()),
            payment,
            header.totalPrice().doubleValue(),
            header.currency(),
            header.milesUsed(),
            header.milesEarned(),
            header.channel(),
            header.serviceVersion(),
            header.createdAt().toString());
    return Optional.of(booking);
  }

  public List<Booking> findByMemberId(String memberId) {
    List<String> pnrs =
        jdbcTemplate.queryForList(
            """
            SELECT s.pnr
            FROM (
              SELECT b.pnr, MAX(b.created_at) AS created_at
              FROM dbo.bookings b
              LEFT JOIN dbo.booking_passengers p ON p.pnr = b.pnr
              WHERE b.lead_member_id = ? OR p.member_id = ?
              GROUP BY b.pnr
            ) AS s
            ORDER BY s.created_at DESC
            """,
            String.class,
            memberId,
            memberId);
    List<Booking> bookings = new ArrayList<>();
    for (String pnr : pnrs) {
      findByPnr(pnr).ifPresent(bookings::add);
    }
    bookings.sort(Comparator.comparing(Booking::createdAt).reversed());
    return bookings;
  }

  public int seatHolderCount(String flightNo, LocalDate flightDate, String seat, String excludePnr, String excludePid) {
    Integer count =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(1)
            FROM dbo.booking_segments s
            JOIN dbo.booking_passengers p ON p.pnr = s.pnr
            WHERE s.segment_id = 'S1'
              AND s.flight_no = ?
              AND s.flight_date = ?
              AND p.seat = ?
              AND NOT (p.pnr = ? AND p.passenger_id = ?)
            """,
            Integer.class,
            flightNo,
            Date.valueOf(flightDate),
            seat,
            excludePnr,
            excludePid);
    return count == null ? 0 : count;
  }

  public Passenger updatePassengerCheckin(String pnr, String passengerId, String seat) {
    int updated =
        jdbcTemplate.update(
            """
            UPDATE dbo.booking_passengers
            SET seat = ?, checked_in = 1, checked_in_at = ?
            WHERE pnr = ? AND passenger_id = ?
            """,
            seat,
            Timestamp.from(Instant.now()),
            pnr,
            passengerId);
    if (updated == 0) {
      return null;
    }
    return jdbcTemplate.queryForObject(
        """
        SELECT passenger_id, pax_type, title, first_name, last_name, member_id, seat, checked_in
        FROM dbo.booking_passengers
        WHERE pnr = ? AND passenger_id = ?
        """,
        (rs, rowNum) ->
            new Passenger(
                rs.getString("passenger_id"),
                rs.getString("pax_type"),
                rs.getString("title"),
                rs.getString("first_name"),
                rs.getString("last_name"),
                rs.getString("member_id"),
                rs.getString("seat"),
                rs.getBoolean("checked_in")),
        pnr,
        passengerId);
  }

  public int updateBookingCabin(String pnr, String cabin) {
    return jdbcTemplate.update(
        """
        UPDATE dbo.booking_segments
        SET cabin = ?, fare_family = 'standard'
        WHERE pnr = ?
        """,
        cabin,
        pnr);
  }

  public void replaceSeedBooking(SeedBookingPersist booking) {
    jdbcTemplate.update("DELETE FROM dbo.booking_segments WHERE pnr = ?", booking.pnr());
    jdbcTemplate.update("DELETE FROM dbo.booking_passengers WHERE pnr = ?", booking.pnr());
    jdbcTemplate.update("DELETE FROM dbo.bookings WHERE pnr = ?", booking.pnr());

    jdbcTemplate.update(
        """
        INSERT INTO dbo.bookings(pnr,status,total_price,currency,miles_used,miles_earned,payment_method,card_last4,payment_member_id,
                                 contact_email,contact_phone,lead_member_id,channel,service_version,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        booking.pnr(),
        booking.status(),
        booking.totalPrice(),
        "SGD",
        booking.milesUsed(),
        booking.milesEarned(),
        booking.paymentMethod(),
        booking.cardLast4(),
        booking.paymentMemberId(),
        booking.contactEmail(),
        booking.contactPhone(),
        booking.leadMemberId(),
        booking.channel(),
        "seed",
        Timestamp.from(booking.createdAt()),
        Timestamp.from(Instant.now()));

    for (SegmentPersist segment : booking.segments()) {
      jdbcTemplate.update(
          """
          INSERT INTO dbo.booking_segments(pnr,segment_id,flight_no,flight_date,origin,destination,departure_local,arrival_local,duration_minutes,aircraft,terminal,cabin,fare_family,unit_price,miles_required)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          """,
          booking.pnr(),
          segment.segmentId(),
          segment.flightNo(),
          Date.valueOf(segment.flightDate()),
          segment.origin(),
          segment.destination(),
          segment.departureLocal(),
          segment.arrivalLocal(),
          segment.durationMinutes(),
          segment.aircraft(),
          segment.terminal(),
          segment.cabin(),
          segment.fareFamily(),
          segment.unitPrice(),
          segment.milesRequired());
    }

    for (PassengerPersist passenger : booking.passengers()) {
      jdbcTemplate.update(
          """
          INSERT INTO dbo.booking_passengers(pnr,passenger_id,pax_type,title,first_name,last_name,date_of_birth,member_id,seat,checked_in,checked_in_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)
          """,
          booking.pnr(),
          passenger.passengerId(),
          passenger.type(),
          passenger.title(),
          passenger.firstName(),
          passenger.lastName(),
          passenger.dateOfBirth() == null ? null : Date.valueOf(passenger.dateOfBirth()),
          passenger.memberId(),
          passenger.seat(),
          passenger.checkedIn(),
          passenger.checkedIn() ? Timestamp.from(Instant.now()) : null);
    }
  }

  public void insertBooking(CreateBookingPersist booking) {
    jdbcTemplate.update(
        """
        INSERT INTO dbo.bookings(pnr,status,total_price,currency,miles_used,miles_earned,payment_method,card_last4,payment_member_id,
                                 contact_email,contact_phone,lead_member_id,channel,service_version,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        booking.pnr(),
        "CONFIRMED",
        booking.totalPrice(),
        "SGD",
        booking.milesUsed(),
        booking.milesEarned(),
        booking.paymentMethod(),
        booking.cardLast4(),
        booking.paymentMemberId(),
        booking.contactEmail(),
        booking.contactPhone(),
        booking.leadMemberId(),
        booking.channel(),
        booking.serviceVersion(),
        Timestamp.from(booking.createdAt()),
        Timestamp.from(booking.createdAt()));

    for (SegmentPersist segment : booking.segments()) {
      jdbcTemplate.update(
          """
          INSERT INTO dbo.booking_segments(pnr,segment_id,flight_no,flight_date,origin,destination,departure_local,arrival_local,duration_minutes,aircraft,terminal,cabin,fare_family,unit_price,miles_required)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          """,
          booking.pnr(),
          segment.segmentId(),
          segment.flightNo(),
          Date.valueOf(segment.flightDate()),
          segment.origin(),
          segment.destination(),
          segment.departureLocal(),
          segment.arrivalLocal(),
          segment.durationMinutes(),
          segment.aircraft(),
          segment.terminal(),
          segment.cabin(),
          segment.fareFamily(),
          segment.unitPrice(),
          segment.milesRequired());
    }

    for (PassengerPersist passenger : booking.passengers()) {
      jdbcTemplate.update(
          """
          INSERT INTO dbo.booking_passengers(pnr,passenger_id,pax_type,title,first_name,last_name,date_of_birth,member_id,seat,checked_in,checked_in_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)
          """,
          booking.pnr(),
          passenger.passengerId(),
          passenger.type(),
          passenger.title(),
          passenger.firstName(),
          passenger.lastName(),
          passenger.dateOfBirth() == null ? null : Date.valueOf(passenger.dateOfBirth()),
          passenger.memberId(),
          passenger.seat(),
          passenger.checkedIn(),
          passenger.checkedIn() ? Timestamp.from(Instant.now()) : null);
    }
  }

  public void upsertAirport(
      String code, String name, String city, String country, String region, String utcOffset, boolean hub) {
    jdbcTemplate.update(
        """
        MERGE dbo.airports AS target
        USING (SELECT ? AS code, ? AS name, ? AS city, ? AS country, ? AS region, ? AS utc_offset, ? AS is_hub) AS source
        ON target.code = source.code
        WHEN MATCHED THEN UPDATE SET name=source.name, city=source.city, country=source.country, region=source.region, utc_offset=source.utc_offset, is_hub=source.is_hub
        WHEN NOT MATCHED THEN INSERT(code,name,city,country,region,utc_offset,is_hub) VALUES(source.code,source.name,source.city,source.country,source.region,source.utc_offset,source.is_hub);
        """,
        code,
        name,
        city,
        country,
        region,
        utcOffset,
        hub);
  }

  public void upsertSchedule(
      String flightNo,
      String origin,
      String destination,
      String departureTime,
      int durationMinutes,
      String aircraft,
      String daysOfWeek,
      String terminal,
      String gatePrefix) {
    jdbcTemplate.update(
        """
        MERGE dbo.flight_schedules AS target
        USING (SELECT ? AS flight_no, ? AS origin, ? AS destination, ? AS departure_time, ? AS duration_minutes, ? AS aircraft, ? AS days_of_week, ? AS terminal, ? AS gate_prefix) AS source
        ON target.flight_no = source.flight_no
        WHEN MATCHED THEN UPDATE SET origin=source.origin, destination=source.destination, departure_time=source.departure_time, duration_minutes=source.duration_minutes, aircraft=source.aircraft, days_of_week=source.days_of_week, terminal=source.terminal, gate_prefix=source.gate_prefix
        WHEN NOT MATCHED THEN INSERT(flight_no,origin,destination,departure_time,duration_minutes,aircraft,days_of_week,terminal,gate_prefix)
        VALUES(source.flight_no,source.origin,source.destination,source.departure_time,source.duration_minutes,source.aircraft,source.days_of_week,source.terminal,source.gate_prefix);
        """,
        flightNo,
        origin,
        destination,
        departureTime,
        durationMinutes,
        aircraft,
        daysOfWeek,
        terminal,
        gatePrefix);
  }

  private List<Segment> loadSegments(String pnr) {
    return jdbcTemplate.query(
        """
        SELECT s.segment_id,s.flight_no,s.flight_date,s.origin,s.destination,s.departure_local,s.arrival_local,s.duration_minutes,s.aircraft,s.terminal,s.cabin,s.fare_family,
               ao.city AS origin_city, ad.city AS destination_city
        FROM dbo.booking_segments s
        JOIN dbo.airports ao ON ao.code = s.origin
        JOIN dbo.airports ad ON ad.code = s.destination
        WHERE s.pnr = ?
        ORDER BY s.segment_id
        """,
        (rs, rowNum) ->
            new Segment(
                rs.getString("segment_id"),
                rs.getString("flight_no"),
                rs.getDate("flight_date").toLocalDate().toString(),
                rs.getString("origin"),
                rs.getString("destination"),
                rs.getString("origin_city"),
                rs.getString("destination_city"),
                rs.getString("departure_local"),
                rs.getString("arrival_local"),
                rs.getInt("duration_minutes"),
                rs.getString("aircraft"),
                rs.getString("terminal"),
                rs.getString("cabin"),
                rs.getString("fare_family"),
                null),
        pnr);
  }

  private List<Passenger> loadPassengers(String pnr) {
    return jdbcTemplate.query(
        """
        SELECT passenger_id,pax_type,title,first_name,last_name,member_id,seat,checked_in
        FROM dbo.booking_passengers
        WHERE pnr = ?
        ORDER BY passenger_id
        """,
        (rs, rowNum) ->
            new Passenger(
                rs.getString("passenger_id"),
                rs.getString("pax_type"),
                rs.getString("title"),
                rs.getString("first_name"),
                rs.getString("last_name"),
                rs.getString("member_id"),
                rs.getString("seat"),
                rs.getBoolean("checked_in")),
        pnr);
  }

  public record SegmentPersist(
      String segmentId,
      String flightNo,
      LocalDate flightDate,
      String origin,
      String destination,
      String departureLocal,
      String arrivalLocal,
      int durationMinutes,
      String aircraft,
      String terminal,
      String cabin,
      String fareFamily,
      BigDecimal unitPrice,
      Integer milesRequired) {}

  public record PassengerPersist(
      String passengerId,
      String type,
      String title,
      String firstName,
      String lastName,
      LocalDate dateOfBirth,
      String memberId,
      String seat,
      boolean checkedIn) {}

  public record CreateBookingPersist(
      String pnr,
      BigDecimal totalPrice,
      int milesUsed,
      int milesEarned,
      String paymentMethod,
      String cardLast4,
      String paymentMemberId,
      String contactEmail,
      String contactPhone,
      String leadMemberId,
      String channel,
      String serviceVersion,
      Instant createdAt,
      List<SegmentPersist> segments,
      List<PassengerPersist> passengers) {}

  public record SeedBookingPersist(
      String pnr,
      String status,
      BigDecimal totalPrice,
      int milesUsed,
      int milesEarned,
      String paymentMethod,
      String cardLast4,
      String paymentMemberId,
      String contactEmail,
      String contactPhone,
      String leadMemberId,
      String channel,
      Instant createdAt,
      List<SegmentPersist> segments,
      List<PassengerPersist> passengers) {}

  private record BookingHeader(
      String pnr,
      String status,
      BigDecimal totalPrice,
      String currency,
      int milesUsed,
      int milesEarned,
      String paymentMethod,
      String cardLast4,
      String paymentMemberId,
      String contactEmail,
      String contactPhone,
      String channel,
      String serviceVersion,
      Instant createdAt) {}
}

