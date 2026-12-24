import { scenarioById } from "./catalog";
import { validateMonkeyConfig, validateScenarioParams } from "./validation";
import { defaultMonkeyConfig } from "./state/store";

describe("scenario validation", () => {
  test("rejects unknown params and out-of-range values", () => {
    const scenario = scenarioById.get("booking-slow-sql");
    expect(scenario).toBeDefined();
    const unknown = validateScenarioParams(scenario!, { nope: 1 });
    expect(unknown.ok).toBe(false);
    const outOfRange = validateScenarioParams(scenario!, { delayMs: 99 });
    expect(outOfRange.ok).toBe(false);
  });

  test("validates enum and enum[] options", () => {
    const scenario = scenarioById.get("gateway-latency-errors")!;
    const invalidEnum = validateScenarioParams(scenario, { statusCode: 501 });
    expect(invalidEnum.ok).toBe(false);
    const valid = validateScenarioParams(scenario, {
      statusCode: 503,
      routes: ["flights", "loyalty"]
    });
    expect(valid.ok).toBe(true);
  });

  test("merges partial params with current values", () => {
    const scenario = scenarioById.get("gateway-latency-errors")!;
    const merged = validateScenarioParams(
      scenario,
      { errorRate: 1 },
      { latencyMs: 5000, routes: ["flights"], statusCode: 500, latencyProbability: 1, errorRate: 0.1 }
    );
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      expect(merged.value.latencyMs).toBe(5000);
      expect(merged.value.errorRate).toBe(1);
      expect(merged.value.statusCode).toBe(500);
    }
  });
});

describe("monkey config validation", () => {
  test("rejects invalid min/mean combination", () => {
    const result = validateMonkeyConfig({
      enabled: true,
      leashed: true,
      schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
      meanTimeBetweenKillsMinutes: 5,
      minTimeBetweenKillsMinutes: 10,
      grouping: "app",
      targetNamespaces: ["core"],
      exceptions: []
    });
    expect(result.ok).toBe(false);
  });

  test("rejects invalid monkey payload shapes", () => {
    const badTypes = validateMonkeyConfig({
      enabled: "true",
      leashed: true,
      schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
      meanTimeBetweenKillsMinutes: 5,
      minTimeBetweenKillsMinutes: 3,
      grouping: "app",
      targetNamespaces: ["core"],
      exceptions: []
    } as never);
    expect(badTypes.ok).toBe(false);
  });

  test("accepts the default monkey config with all default exceptions", () => {
    const result = validateMonkeyConfig(defaultMonkeyConfig);
    expect(result.ok).toBe(true);
  });

  test("accepts every §3.1 workload name in monkey exceptions", () => {
    const result = validateMonkeyConfig({
      ...defaultMonkeyConfig,
      exceptions: [
        "web",
        "gateway",
        "booking-svc",
        "legacy-fares",
        "loyalty-svc",
        "checkin-svc",
        "notify-worker",
        "boarding-pass-lambda",
        "chaos-control",
        "assistant-svc",
        "litellm",
        "mock-llm",
        "mssql",
        "mysql",
        "redpanda",
        "aws-local",
        "otel-agent",
        "otel-gateway",
        "seed",
        "straits-air-web",
        "straits-air-mobile"
      ]
    });
    expect(result.ok).toBe(true);
  });
});
