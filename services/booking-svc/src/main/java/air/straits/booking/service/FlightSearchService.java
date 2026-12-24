package air.straits.booking.service;

import air.straits.booking.chaos.ChaosClient;
import air.straits.booking.chaos.ChaosFault;
import air.straits.booking.chaos.ChaosSupport;
import air.straits.booking.client.FaresClient;
import air.straits.booking.model.Fare;
import air.straits.booking.model.FareQuoteResponse;
import air.straits.booking.model.FlightOption;
import air.straits.booking.model.FlightSearchResponse;
import air.straits.booking.repo.ScheduleRepository;
import io.opentelemetry.api.trace.Span;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import air.straits.booking.web.TraceHeadersFilter;

@Service
public class FlightSearchService {
  private static final Map<String, Integer> FARE_ORDER =
      Map.of(
          "lite", 1,
          "value", 2,
          "standard", 3,
          "flexi", 4,
          "saver", 5,
          "advantage", 6);
  private final ScheduleRepository scheduleRepository;
  private final FaresClient faresClient;
  private final FareRules fareRules;
  private final TimeCalc timeCalc;
  private final ChaosClient chaosClient;
  private final ChaosSupport chaosSupport;
  private final JdbcTemplate jdbcTemplate;

  public FlightSearchService(
      ScheduleRepository scheduleRepository,
      FaresClient faresClient,
      FareRules fareRules,
      TimeCalc timeCalc,
      ChaosClient chaosClient,
      ChaosSupport chaosSupport,
      JdbcTemplate jdbcTemplate) {
    this.scheduleRepository = scheduleRepository;
    this.faresClient = faresClient;
    this.fareRules = fareRules;
    this.timeCalc = timeCalc;
    this.chaosClient = chaosClient;
    this.chaosSupport = chaosSupport;
    this.jdbcTemplate = jdbcTemplate;
  }

  public FlightSearchResponse search(
      String from, String to, LocalDate date, String cabin, int adults, int children, int infants, boolean redeem) {
    maybeInjectSlowSql();
    maybeInjectBadDeployLatency();

    List<ScheduleRepository.ScheduleRow> schedules = scheduleRepository.findByRoute(from, to);
    if (schedules.isEmpty()) {
      return emptyResponse(from, to, date, cabin, adults, children, infants, redeem);
    }

    List<String> flightNos = schedules.stream().map(ScheduleRepository.ScheduleRow::flightNo).toList();
    List<LocalDate> stripDates = new ArrayList<>();
    for (int i = -3; i <= 3; i++) {
      stripDates.add(date.plusDays(i));
    }
    List<String> dateStrings = stripDates.stream().map(LocalDate::toString).toList();

    FareQuoteResponse quoteResponse = faresClient.quote(from, to, cabin, redeem, dateStrings, flightNos);
    Map<String, List<FareQuoteResponse.FareQuote>> quoteByDateAndFlight = new HashMap<>();
    for (FareQuoteResponse.FareQuote quote : quoteResponse.quotes()) {
      String key = quote.date() + "|" + quote.flightNo();
      quoteByDateAndFlight.computeIfAbsent(key, k -> new ArrayList<>()).add(quote);
    }

    List<FlightSearchResponse.DateStripEntry> strip = new ArrayList<>();
    for (LocalDate stripDate : stripDates) {
      Double lowestPrice = null;
      Integer lowestMiles = null;
      boolean available = false;
      for (ScheduleRepository.ScheduleRow schedule : schedules) {
        if (!schedule.operatesOn(stripDate)) {
          continue;
        }
        available = true;
        List<FareQuoteResponse.FareQuote> quotes =
            quoteByDateAndFlight.getOrDefault(stripDate + "|" + schedule.flightNo(), List.of());
        for (FareQuoteResponse.FareQuote quote : quotes) {
          if (redeem) {
            if (quote.milesRequired() != null
                && (lowestMiles == null || quote.milesRequired() < lowestMiles)) {
              lowestMiles = quote.milesRequired();
            }
          } else if (lowestPrice == null || quote.price() < lowestPrice) {
            lowestPrice = quote.price();
          }
        }
      }
      strip.add(new FlightSearchResponse.DateStripEntry(stripDate.toString(), lowestPrice, lowestMiles, available));
    }

    List<FlightOption> flights = new ArrayList<>();
    for (ScheduleRepository.ScheduleRow schedule : schedules) {
      if (!schedule.operatesOn(date)) {
        continue;
      }
      List<FareQuoteResponse.FareQuote> quotes =
          new ArrayList<>(quoteByDateAndFlight.getOrDefault(date + "|" + schedule.flightNo(), List.of()));
      quotes.sort(
          Comparator.comparingInt(q -> FARE_ORDER.getOrDefault(q.fareFamily().toLowerCase(), Integer.MAX_VALUE)));
      List<Fare> fares = new ArrayList<>();
      for (FareQuoteResponse.FareQuote quote : quotes) {
        int milesEarned = fareRules.milesEarned(cabin, quote.fareFamily(), schedule.durationMinutes());
        fares.add(
            new Fare(
                quote.fareFamily(),
                fareRules.fareName(cabin, quote.fareFamily()),
                cabin,
                quote.price(),
                "SGD",
                quote.milesRequired(),
                quote.seatsLeft(),
                fareRules.refundable(quote.fareFamily()),
                fareRules.changeFee(quote.fareFamily()),
                fareRules.baggageKg(cabin, quote.fareFamily()),
                milesEarned));
      }
      var departure = timeCalc.departureAt(date.toString(), schedule.departureTime(), schedule.originOffset());
      var arrival =
          timeCalc.arrivalAt(
              date.toString(),
              schedule.departureTime(),
              schedule.durationMinutes(),
              schedule.originOffset(),
              schedule.destinationOffset());
      flights.add(
          new FlightOption(
              schedule.flightNo() + "-" + date,
              schedule.flightNo(),
              schedule.origin(),
              schedule.destination(),
              departure.toString(),
              arrival.toString(),
              schedule.durationMinutes(),
              0,
              schedule.aircraft(),
              schedule.terminal(),
              fares));
    }

    Span.current().setAttribute("search.result_count", flights.size());
    Span.current().setAttribute("flight.origin", from);
    Span.current().setAttribute("flight.destination", to);
    Span.current().setAttribute("flight.date", date.toString());

    return new FlightSearchResponse(
        new FlightSearchResponse.SearchQuery(
            from,
            to,
            date.toString(),
            cabin,
            new FlightSearchResponse.Passengers(adults, children, infants),
            redeem),
        "SGD",
        strip,
        flights);
  }

  private FlightSearchResponse emptyResponse(
      String from, String to, LocalDate date, String cabin, int adults, int children, int infants, boolean redeem) {
    List<FlightSearchResponse.DateStripEntry> strip = new ArrayList<>();
    for (int i = -3; i <= 3; i++) {
      strip.add(new FlightSearchResponse.DateStripEntry(date.plusDays(i).toString(), null, null, false));
    }
    return new FlightSearchResponse(
        new FlightSearchResponse.SearchQuery(
            from,
            to,
            date.toString(),
            cabin,
            new FlightSearchResponse.Passengers(adults, children, infants),
            redeem),
        "SGD",
        strip,
        List.of());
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
    chaosSupport.markSpan(fault.get());
    setChaosScenario(fault.get().scenario());
    jdbcTemplate.execute("WAITFOR DELAY '" + formatWaitFor(delayMs) + "'");
  }

  private void maybeInjectBadDeployLatency() {
    Optional<ChaosFault> bad = chaosClient.fault("badDeploy");
    if (bad.isEmpty() || !chaosClient.isBadDeployActive()) {
      return;
    }
    long extraLatencyMs = chaosSupport.intParam(bad.get(), "extraLatencyMs", 300);
    if (extraLatencyMs > 0) {
      chaosSupport.markSpan(bad.get());
      setChaosScenario(bad.get().scenario());
      chaosSupport.injectDelay(bad.get(), extraLatencyMs);
    }
  }

  private String formatWaitFor(long delayMs) {
    long safe = Math.max(0, Math.min(10_000, delayMs));
    long seconds = safe / 1000;
    long millis = safe % 1000;
    return "00:00:%02d.%03d".formatted(seconds, millis);
  }

  private void setChaosScenario(String scenario) {
    var attrs = RequestContextHolder.getRequestAttributes();
    if (attrs instanceof ServletRequestAttributes sra) {
      HttpServletRequest req = sra.getRequest();
      req.setAttribute(TraceHeadersFilter.CHAOS_SCENARIO_ATTR, scenario);
    }
  }
}

