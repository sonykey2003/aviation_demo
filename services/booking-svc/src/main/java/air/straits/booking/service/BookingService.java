package air.straits.booking.service;

import air.straits.booking.chaos.ChaosClient;
import air.straits.booking.chaos.ChaosFault;
import air.straits.booking.chaos.ChaosSupport;
import air.straits.booking.client.FaresClient;
import air.straits.booking.client.LoyaltyClient;
import air.straits.booking.config.AppProperties;
import air.straits.booking.model.Booking;
import air.straits.booking.model.CheckinRequest;
import air.straits.booking.model.CreateBookingRequest;
import air.straits.booking.model.FareQuoteResponse;
import air.straits.booking.model.Passenger;
import air.straits.booking.model.SeedRequest;
import air.straits.booking.model.Segment;
import air.straits.booking.model.UpgradeCabinRequest;
import air.straits.booking.repo.BookingRepository;
import air.straits.booking.repo.ScheduleRepository;
import air.straits.booking.web.ApiException;
import air.straits.booking.web.TraceHeadersFilter;
import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.api.common.Attributes;
import io.opentelemetry.api.metrics.LongCounter;
import io.opentelemetry.api.trace.Span;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
public class BookingService {
  private static final String SCENARIO_SLOW_SQL = "booking-slow-sql";
  private static final String SCENARIO_BAD_DEPLOY = "booking-bad-deploy";
  private static final LongCounter BOOKINGS_CREATED_COUNTER =
      GlobalOpenTelemetry.getMeter("booking-svc").counterBuilder("bookings.created").build();

  private final BookingRepository bookingRepository;
  private final ScheduleRepository scheduleRepository;
  private final FaresClient faresClient;
  private final LoyaltyClient loyaltyClient;
  private final TimeCalc timeCalc;
  private final FareRules fareRules;
  private final PnrGenerator pnrGenerator;
  private final AppProperties properties;
  private final ChaosClient chaosClient;
  private final ChaosSupport chaosSupport;
  private final JdbcTemplate jdbcTemplate;

  public BookingService(
      BookingRepository bookingRepository,
      ScheduleRepository scheduleRepository,
      FaresClient faresClient,
      LoyaltyClient loyaltyClient,
      TimeCalc timeCalc,
      FareRules fareRules,
      PnrGenerator pnrGenerator,
      AppProperties properties,
      ChaosClient chaosClient,
      ChaosSupport chaosSupport,
      JdbcTemplate jdbcTemplate) {
    this.bookingRepository = bookingRepository;
    this.scheduleRepository = scheduleRepository;
    this.faresClient = faresClient;
    this.loyaltyClient = loyaltyClient;
    this.timeCalc = timeCalc;
    this.fareRules = fareRules;
    this.pnrGenerator = pnrGenerator;
    this.properties = properties;
    this.chaosClient = chaosClient;
    this.chaosSupport = chaosSupport;
    this.jdbcTemplate = jdbcTemplate;
  }

  @Transactional
  public Booking createBooking(CreateBookingRequest request) {
    validateCreate(request);
    maybeInjectSlowSql();
    maybeInjectBadDeployLatency();
    maybeInjectBadDeployError(request);

    int paidPax = countPaidPassengers(request.passengers());
    int infants = (int) request.passengers().stream().filter(p -> "infant".equals(p.type())).count();
    boolean award = "miles".equals(request.payment().method());

    List<BookingRepository.SegmentPersist> segments = new ArrayList<>();
    int totalMilesRequired = 0;
    int perPaxMilesEarnedSum = 0;
    BigDecimal totalPrice = BigDecimal.ZERO;

    for (int i = 0; i < request.segments().size(); i++) {
      CreateBookingRequest.SegmentInput segmentInput = request.segments().get(i);
      ScheduleRepository.ScheduleRow schedule = scheduleRepository.getSchedule(segmentInput.flightNo());
      if (schedule == null) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Unknown flight number");
      }

      FareQuoteResponse quoteResponse =
          faresClient.quote(
              segmentInput.origin(),
              segmentInput.destination(),
              segmentInput.cabin(),
              award,
              List.of(segmentInput.date()),
              List.of(segmentInput.flightNo()));

      FareQuoteResponse.FareQuote quote =
          quoteResponse.quotes().stream()
              .filter(q -> q.fareFamily().equals(segmentInput.fareFamily()))
              .findFirst()
              .orElseThrow(
                  () ->
                      new ApiException(
                          HttpStatus.CONFLICT, "FARE_CHANGED", "Selected fare is no longer available"));

      BigDecimal unitPrice = BigDecimal.valueOf(quote.price()).setScale(2, RoundingMode.HALF_UP);
      BigDecimal segmentPrice = unitPrice.multiply(BigDecimal.valueOf(paidPax));
      BigDecimal infantPrice =
          unitPrice.multiply(BigDecimal.valueOf(0.10)).setScale(2, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(infants));
      totalPrice = totalPrice.add(segmentPrice).add(infantPrice);
      if (quote.milesRequired() != null) {
        totalMilesRequired += quote.milesRequired() * paidPax;
      }
      perPaxMilesEarnedSum += fareRules.milesEarned(segmentInput.cabin(), segmentInput.fareFamily(), schedule.durationMinutes());

      OffsetDateTime departure =
          timeCalc.departureAt(segmentInput.date(), schedule.departureTime(), schedule.originOffset());
      OffsetDateTime arrival =
          timeCalc.arrivalAt(
              segmentInput.date(),
              schedule.departureTime(),
              schedule.durationMinutes(),
              schedule.originOffset(),
              schedule.destinationOffset());

      segments.add(
          new BookingRepository.SegmentPersist(
              "S" + (i + 1),
              segmentInput.flightNo(),
              LocalDate.parse(segmentInput.date()),
              segmentInput.origin(),
              segmentInput.destination(),
              departure.toString(),
              arrival.toString(),
              schedule.durationMinutes(),
              schedule.aircraft(),
              schedule.terminal(),
              segmentInput.cabin(),
              segmentInput.fareFamily(),
              unitPrice,
              quote.milesRequired()));
    }

    int milesUsed = award ? totalMilesRequired : 0;
    if (award) {
      int requestMiles = request.payment().milesAmount() == null ? 0 : request.payment().milesAmount();
      if (requestMiles != totalMilesRequired) {
        throw new ApiException(
            HttpStatus.CONFLICT, "FARE_CHANGED", "Miles amount no longer matches current award fares");
      }
    }

    int milesEarned = award ? 0 : perPaxMilesEarnedSum * paidPax;
    String pnr = generateUniquePnr();
    Instant now = Instant.now();

    List<BookingRepository.PassengerPersist> passengers = new ArrayList<>();
    String leadMemberId = null;
    for (int i = 0; i < request.passengers().size(); i++) {
      CreateBookingRequest.PassengerInput input = request.passengers().get(i);
      if (i == 0) {
        leadMemberId = input.memberId();
      }
      passengers.add(
          new BookingRepository.PassengerPersist(
              "P" + (i + 1),
              input.type(),
              input.title(),
              input.firstName(),
              input.lastName(),
              LocalDate.parse(input.dateOfBirth()),
              input.memberId(),
              null,
              false));
    }

    bookingRepository.insertBooking(
        new BookingRepository.CreateBookingPersist(
            pnr,
            totalPrice.setScale(2, RoundingMode.HALF_UP),
            milesUsed,
            milesEarned,
            request.payment().method(),
            request.payment().cardLast4(),
            request.payment().memberId(),
            request.contact().email(),
            request.contact().phone(),
            leadMemberId,
            request.channel(),
            properties.getServiceVersion(),
            now,
            segments,
            passengers));

    Booking booking =
        bookingRepository
            .findByPnr(pnr)
            .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Booking insert failed"));

    if ("card".equals(request.payment().method())) {
      Segment firstSegment = booking.segments().getFirst();
      for (Passenger p : booking.passengers()) {
        if ("infant".equals(p.type()) || p.memberId() == null || p.memberId().isBlank()) {
          continue;
        }
        loyaltyClient.accrue(
            p.memberId(),
            booking.pnr(),
            firstSegment.flightNo(),
            firstSegment.origin(),
            firstSegment.destination(),
            firstSegment.cabin(),
            firstSegment.fareFamily(),
            perPaxMilesEarnedSum);
      }
    }

    BOOKINGS_CREATED_COUNTER.add(
        1,
        Attributes.of(
            AttributeKey.stringKey("booking.cabin"), booking.segments().getFirst().cabin(),
            AttributeKey.stringKey("booking.channel"), booking.channel(),
            AttributeKey.stringKey("booking.payment_method"), booking.payment().method()));
    Span.current().setAttribute("booking.pnr", booking.pnr());
    Span.current().setAttribute("booking.cabin", booking.segments().getFirst().cabin());
    Span.current().setAttribute("booking.fare_family", booking.segments().getFirst().fareFamily());
    Span.current().setAttribute("booking.channel", booking.channel());
    Span.current().setAttribute("booking.payment_method", booking.payment().method());
    Span.current().setAttribute("booking.total_price", booking.totalPrice());
    return withFareNames(booking);
  }

  public Booking getBooking(String pnr, String lastName) {
    Booking booking =
        bookingRepository
            .findByPnrForLastName(pnr, lastName)
            .orElseThrow(
                () ->
                    new ApiException(
                        HttpStatus.NOT_FOUND,
                        "BOOKING_NOT_FOUND",
                        "No booking found for PNR %s and last name %s".formatted(pnr, lastName)));
    Span.current().setAttribute("booking.pnr", booking.pnr());
    return withFareNames(booking);
  }

  public List<Booking> getByMember(String memberId) {
    List<Booking> bookings = bookingRepository.findByMemberId(memberId);
    List<Booking> enriched = new ArrayList<>(bookings.size());
    for (Booking booking : bookings) {
      enriched.add(withFareNames(booking));
    }
    return enriched;
  }

  @Transactional
  public Passenger checkInPassenger(String pnr, String passengerId, CheckinRequest request) {
    Booking booking =
        bookingRepository
            .findByPnr(pnr)
            .orElseThrow(
                () ->
                    new ApiException(
                        HttpStatus.NOT_FOUND,
                        "BOOKING_NOT_FOUND",
                        "No booking found for PNR %s".formatted(pnr)));

    Segment s1 = booking.segments().stream().filter(s -> "S1".equals(s.segmentId())).findFirst().orElse(null);
    if (s1 == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Booking has no S1 segment");
    }
    int seatHolders =
        bookingRepository.seatHolderCount(
            s1.flightNo(), LocalDate.parse(s1.date()), request.seat(), pnr, passengerId);
    if (seatHolders > 0) {
      throw new ApiException(HttpStatus.CONFLICT, "SEAT_TAKEN", "Seat is already taken");
    }

    Passenger updated = bookingRepository.updatePassengerCheckin(pnr, passengerId, request.seat());
    if (updated == null) {
      throw new ApiException(HttpStatus.NOT_FOUND, "PASSENGER_NOT_FOUND", "Passenger not found");
    }
    return updated;
  }

  @Transactional
  public Booking upgradeCabin(String pnr, UpgradeCabinRequest request) {
    Booking booking =
        bookingRepository
            .findByPnr(pnr)
            .orElseThrow(
                () ->
                    new ApiException(
                        HttpStatus.NOT_FOUND,
                        "BOOKING_NOT_FOUND",
                        "No booking found for PNR %s".formatted(pnr)));

    if (bookingRepository.updateBookingCabin(pnr, request.cabin()) == 0) {
      throw new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "No booking found");
    }
    return withFareNames(
        bookingRepository
            .findByPnr(pnr)
            .orElseThrow(
                () ->
                    new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "No booking found")));
  }

  @Transactional
  public Map<String, Integer> seed(SeedRequest request) {
    int airports = 0;
    int schedules = 0;
    int bookings = 0;

    if (request.airports() != null) {
      for (var airport : request.airports()) {
        bookingRepository.upsertAirport(
            airport.code(),
            airport.name(),
            airport.city(),
            airport.country(),
            airport.region(),
            airport.utcOffset(),
            airport.isHub());
        airports++;
      }
    }
    if (request.schedules() != null) {
      for (var schedule : request.schedules()) {
        bookingRepository.upsertSchedule(
            schedule.flightNo(),
            schedule.origin(),
            schedule.destination(),
            schedule.departureTime(),
            schedule.durationMinutes(),
            schedule.aircraft(),
            schedule.daysOfWeek(),
            schedule.terminal(),
            schedule.gatePrefix());
        schedules++;
      }
    }
    if (request.bookings() != null) {
      for (var booking : request.bookings()) {
        bookings++;
        bookingRepository.replaceSeedBooking(toSeedPersist(booking));
      }
    }
    return Map.of("airports", airports, "schedules", schedules, "bookings", bookings);
  }

  private BookingRepository.SeedBookingPersist toSeedPersist(SeedRequest.SeedBooking booking) {
    List<BookingRepository.SegmentPersist> segments = new ArrayList<>();
    for (var segment : booking.segments()) {
      ScheduleRepository.ScheduleRow schedule = scheduleRepository.getSchedule(segment.flightNo());
      if (schedule == null) {
        continue;
      }
      OffsetDateTime dep =
          timeCalc.departureAt(segment.date(), schedule.departureTime(), schedule.originOffset());
      OffsetDateTime arr =
          timeCalc.arrivalAt(
              segment.date(),
              schedule.departureTime(),
              schedule.durationMinutes(),
              schedule.originOffset(),
              schedule.destinationOffset());
      segments.add(
          new BookingRepository.SegmentPersist(
              segment.segmentId(),
              segment.flightNo(),
              LocalDate.parse(segment.date()),
              schedule.origin(),
              schedule.destination(),
              dep.toString(),
              arr.toString(),
              schedule.durationMinutes(),
              schedule.aircraft(),
              schedule.terminal(),
              segment.cabin(),
              segment.fareFamily(),
              BigDecimal.valueOf(segment.unitPrice()),
              segment.milesRequired()));
    }
    List<BookingRepository.PassengerPersist> passengers = new ArrayList<>();
    String leadMember = null;
    for (int i = 0; i < booking.passengers().size(); i++) {
      var p = booking.passengers().get(i);
      if (i == 0) {
        leadMember = p.memberId();
      }
      passengers.add(
          new BookingRepository.PassengerPersist(
              p.passengerId(),
              p.type(),
              p.title(),
              p.firstName(),
              p.lastName(),
              p.dateOfBirth() == null ? null : LocalDate.parse(p.dateOfBirth()),
              p.memberId(),
              p.seat(),
              p.checkedIn()));
    }
    return new BookingRepository.SeedBookingPersist(
        booking.pnr(),
        booking.status(),
        BigDecimal.valueOf(booking.totalPrice()),
        booking.milesUsed() == null ? 0 : booking.milesUsed(),
        booking.milesEarned() == null ? 0 : booking.milesEarned(),
        booking.payment().method(),
        booking.payment().cardLast4(),
        booking.payment().memberId(),
        booking.contact().email(),
        booking.contact().phone(),
        leadMember,
        booking.channel(),
        Instant.parse(booking.createdAt()),
        segments,
        passengers);
  }

  private void validateCreate(CreateBookingRequest request) {
    if (request.segments() == null || request.segments().isEmpty() || request.segments().size() > 2) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "segments must have 1 or 2 items");
    }
    if (request.passengers() == null || request.passengers().isEmpty() || request.passengers().size() > 9) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "passengers must have 1-9 items");
    }
    if (!"adult".equals(request.passengers().getFirst().type())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "first passenger must be adult");
    }
    int adults = (int) request.passengers().stream().filter(p -> "adult".equals(p.type())).count();
    int infants = (int) request.passengers().stream().filter(p -> "infant".equals(p.type())).count();
    if (infants > adults) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "infants cannot exceed adults");
    }
    if (request.segments().size() == 2) {
      CreateBookingRequest.SegmentInput s1 = request.segments().get(0);
      CreateBookingRequest.SegmentInput s2 = request.segments().get(1);
      if (!s1.origin().equals(s2.destination())
          || !s1.destination().equals(s2.origin())
          || !LocalDate.parse(s2.date()).isAfter(LocalDate.parse(s1.date()))) {
        throw new ApiException(
            HttpStatus.BAD_REQUEST,
            "VALIDATION_ERROR",
            "return segment must reverse route and be on a later date");
      }
    }
    if ("card".equals(request.payment().method())
        && (request.payment().cardLast4() == null || !request.payment().cardLast4().matches("^\\d{4}$"))) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "cardLast4 must be 4 digits");
    }
    if ("miles".equals(request.payment().method())
        && (request.payment().memberId() == null || request.payment().milesAmount() == null || request.payment().milesAmount() <= 0)) {
      throw new ApiException(
          HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "miles payment requires memberId and milesAmount > 0");
    }
  }

  private int countPaidPassengers(List<CreateBookingRequest.PassengerInput> passengers) {
    int count = 0;
    for (var p : passengers) {
      if (!"infant".equals(p.type())) {
        count++;
      }
    }
    return count;
  }

  private void maybeInjectSlowSql() {
    Optional<ChaosFault> fault = chaosClient.fault("slowSql");
    if (fault.isEmpty()) {
      return;
    }
    double probability = chaosSupport.doubleParam(fault.get(), "probability", 0.5);
    if (!chaosSupport.shouldInject(probability)) {
      return;
    }
    long delayMs = chaosSupport.intParam(fault.get(), "delayMs", 2500);
    markChaos(fault.get());
    jdbcTemplate.execute("WAITFOR DELAY '" + formatWaitFor(delayMs) + "'");
  }

  private void maybeInjectBadDeployLatency() {
    Optional<ChaosFault> fault = chaosClient.fault("badDeploy");
    if (fault.isEmpty() || !chaosClient.isBadDeployActive()) {
      return;
    }
    long extraLatencyMs = chaosSupport.intParam(fault.get(), "extraLatencyMs", 300);
    if (extraLatencyMs > 0) {
      markChaos(fault.get());
      chaosSupport.injectDelay(fault.get(), extraLatencyMs);
    }
  }

  private void maybeInjectBadDeployError(CreateBookingRequest request) {
    Optional<ChaosFault> fault = chaosClient.fault("badDeploy");
    if (fault.isEmpty() || !chaosClient.isBadDeployActive()) {
      return;
    }
    double errorRate = chaosSupport.doubleParam(fault.get(), "errorRate", 0.3);
    if (chaosSupport.shouldInject(errorRate)) {
      markChaos(fault.get());
      String fareFamily = request.segments().isEmpty() ? "unknown" : request.segments().getFirst().fareFamily();
      throw new IllegalStateException("Fare rule cache returned null for fareFamily=" + fareFamily);
    }
  }

  private Booking withFareNames(Booking booking) {
    List<Segment> withNames = new ArrayList<>();
    for (Segment s : booking.segments()) {
      withNames.add(
          new Segment(
              s.segmentId(),
              s.flightNo(),
              s.date(),
              s.origin(),
              s.destination(),
              s.originCity(),
              s.destinationCity(),
              s.departure(),
              s.arrival(),
              s.durationMinutes(),
              s.aircraft(),
              s.terminal(),
              s.cabin(),
              s.fareFamily(),
              fareRules.fareName(s.cabin(), s.fareFamily())));
    }
    return new Booking(
        booking.pnr(),
        booking.status(),
        withNames,
        booking.passengers(),
        booking.contact(),
        booking.payment(),
        booking.totalPrice(),
        booking.currency(),
        booking.milesUsed(),
        booking.milesEarned(),
        booking.channel(),
        booking.serviceVersion(),
        booking.createdAt());
  }

  private String generateUniquePnr() {
    for (int i = 0; i < 20; i++) {
      String pnr = pnrGenerator.nextPnr();
      if (bookingRepository.findByPnr(pnr).isEmpty()) {
        return pnr;
      }
    }
    throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Unable to generate unique PNR");
  }

  private String formatWaitFor(long delayMs) {
    long safe = Math.max(0, Math.min(10_000, delayMs));
    long seconds = safe / 1000;
    long millis = safe % 1000;
    return "00:00:%02d.%03d".formatted(seconds, millis);
  }

  private void markChaos(ChaosFault fault) {
    chaosSupport.markSpan(fault);
    setChaosScenario(fault.scenario());
  }

  private void setChaosScenario(String scenario) {
    var attrs = RequestContextHolder.getRequestAttributes();
    if (attrs instanceof ServletRequestAttributes sra) {
      HttpServletRequest req = sra.getRequest();
      req.setAttribute(TraceHeadersFilter.CHAOS_SCENARIO_ATTR, scenario);
    }
  }
}

