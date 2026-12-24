package air.straits.booking.chaos;

import air.straits.booking.config.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class ChaosClient {
  private static final Logger LOG = LoggerFactory.getLogger(ChaosClient.class);
  private static final String SERVICE = "booking-svc";

  private final RestClient restClient;
  private final ObjectMapper objectMapper = new ObjectMapper();
  private final AppProperties properties;
  private final ChaosExit chaosExit;
  private final AtomicReference<ChaosFlagsSnapshot> snapshotRef =
      new AtomicReference<>(new ChaosFlagsSnapshot(SERVICE, 0, Instant.EPOCH, Collections.emptyMap()));
  private volatile Instant lastSuccess = Instant.EPOCH;
  private volatile boolean restartInFlight;

  public ChaosClient(
      @Qualifier("chaosRestClient") RestClient chaosRestClient,
      AppProperties properties,
      ChaosExit chaosExit) {
    this.restClient = chaosRestClient;
    this.properties = properties;
    this.chaosExit = chaosExit;
  }

  @PostConstruct
  void bootstrapPoll() {
    pollOnce();
  }

  @Scheduled(fixedDelayString = "${straits.chaos.poll-interval-ms:5000}")
  public void poll() {
    pollOnce();
  }

  public Optional<ChaosFault> fault(String flagKey) {
    if (isStale()) {
      return Optional.empty();
    }
    ChaosFault fault = snapshotRef.get().faults().get(flagKey);
    if (fault == null || !fault.enabled()) {
      return Optional.empty();
    }
    return Optional.of(fault);
  }

  public List<String> activeFaults() {
    if (isStale()) {
      return List.of();
    }
    List<String> active = new ArrayList<>();
    for (ChaosFault fault : snapshotRef.get().faults().values()) {
      if (fault.enabled()) {
        active.add(fault.scenario());
      }
    }
    return active;
  }

  public boolean isBadDeployActive() {
    return properties.getChaos().isBadDeployActive()
        || !Objects.equals(properties.getServiceVersion(), properties.getBaselineVersion());
  }

  public String runningVersion() {
    return properties.getServiceVersion();
  }

  private void pollOnce() {
    try {
      String json =
          restClient.get().uri("/api/chaos/flags/" + SERVICE).retrieve().body(String.class);
      if (json == null || json.isBlank()) {
        return;
      }
      ChaosFlagsSnapshot previous = snapshotRef.get();
      ChaosFlagsSnapshot parsed = parseSnapshot(json);
      snapshotRef.set(parsed);
      lastSuccess = Instant.now();
      logChanges(previous, parsed);
      maybeRestartForVersionChange(parsed);
    } catch (Exception ex) {
      LOG.debug("Chaos poll failed: {}", ex.getMessage());
    }
  }

  private void maybeRestartForVersionChange(ChaosFlagsSnapshot snapshot) {
    if (!properties.getChaos().isRestartOnVersionChange()) {
      return;
    }
    Optional<ChaosFault> badDeployFault =
        Optional.ofNullable(snapshot.faults().get("badDeploy")).filter(ChaosFault::enabled);
    boolean desiredBad = badDeployFault.isPresent();
    String desiredVersion =
        badDeployFault.map(f -> String.valueOf(f.params().getOrDefault("version", ""))).orElse("");

    boolean currentBad = properties.getChaos().isBadDeployActive();
    boolean versionMismatch = desiredBad && !Objects.equals(desiredVersion, runningVersion());
    if ((desiredBad != currentBad || versionMismatch) && !restartInFlight) {
      restartInFlight = true;
      LOG.warn("version change requested, restarting");
      Thread t =
          new Thread(
              () -> {
                try {
                  Thread.sleep(1000);
                } catch (InterruptedException ignored) {
                  Thread.currentThread().interrupt();
                }
                chaosExit.exit(0);
              },
              "chaos-restart");
      t.setDaemon(true);
      t.start();
    }
  }

  private void logChanges(ChaosFlagsSnapshot previous, ChaosFlagsSnapshot current) {
    for (Map.Entry<String, ChaosFault> entry : current.faults().entrySet()) {
      ChaosFault before = previous.faults().get(entry.getKey());
      ChaosFault after = entry.getValue();
      boolean changed =
          before == null
              || before.enabled() != after.enabled()
              || !Objects.equals(before.params(), after.params());
      if (changed) {
        LOG.info(
            "Chaos flag {} -> enabled={} scenario={} params={}",
            entry.getKey(),
            after.enabled(),
            after.scenario(),
            after.params());
      }
    }
  }

  private boolean isStale() {
    long staleMs = Math.max(properties.getChaos().getStaleAfterMs(), 1);
    return Duration.between(lastSuccess, Instant.now()).toMillis() > staleMs;
  }

  private ChaosFlagsSnapshot parseSnapshot(String json) throws Exception {
    JsonNode root = objectMapper.readTree(json);
    long revision = root.path("revision").asLong(0L);
    String service = root.path("service").asText(SERVICE);
    Instant generatedAt =
        root.hasNonNull("generatedAt")
            ? Instant.parse(root.path("generatedAt").asText())
            : Instant.now();

    Map<String, ChaosFault> faults = new HashMap<>();
    JsonNode faultsNode = root.path("faults");
    if (faultsNode.isObject()) {
      faultsNode
          .fields()
          .forEachRemaining(
              e -> {
                JsonNode node = e.getValue();
                boolean enabled = node.path("enabled").asBoolean(false);
                String scenario = node.path("scenario").asText("");
                Instant activeSince =
                    node.hasNonNull("activeSince")
                        ? Instant.parse(node.path("activeSince").asText())
                        : null;
                Map<String, Object> params =
                    objectMapper.convertValue(
                        node.path("params"),
                        objectMapper
                            .getTypeFactory()
                            .constructMapType(Map.class, String.class, Object.class));
                faults.put(e.getKey(), new ChaosFault(scenario, e.getKey(), enabled, params, activeSince));
              });
    }
    return new ChaosFlagsSnapshot(service, revision, generatedAt, faults);
  }
}

