import { GROUPS, SCENARIOS } from "./catalog";

describe("catalog integrity", () => {
  test("contains expected groups and scenarios", () => {
    expect(GROUPS).toHaveLength(8);
    expect(SCENARIOS).toHaveLength(14);

    const scenarioIds = new Set(SCENARIOS.map((scenario) => scenario.id));
    for (const group of GROUPS) {
      for (const id of group.scenarioIds) {
        expect(scenarioIds.has(id)).toBe(true);
      }
    }

    const requiredFlagKeys = [
      "slowSql",
      "latencyErrors",
      "consumerLag",
      "poisonMessage",
      "throttle",
      "coldStart",
      "llmTimeout",
      "llmRetryLoop",
      "llmTokenSpike",
      "memoryLeak",
      "crashLoop",
      "badDeploy",
      "cpuSpike",
      "errors"
    ];
    const keys = new Set(SCENARIOS.map((scenario) => scenario.flagKey));
    for (const key of requiredFlagKeys) {
      expect(keys.has(key)).toBe(true);
    }
  });

  test("keeps plan verbatim copy for scenario descriptions and expected alerts", () => {
    const byId = new Map(SCENARIOS.map((scenario) => [scenario.id, scenario]));
    expect(byId.get("lambda-throttle")?.description).toBe(
      "AWS: reserved concurrency set to 0; local: runner simulates throttling."
    );
    expect(byId.get("llm-retry-loop")?.description).toBe(
      "assistant-svc treats every LLM response as invalid and retries."
    );
    expect(byId.get("llm-token-spike")?.description).toBe("Prompt context inflated by `multiplier`.");
    expect(byId.get("loyalty-memory-leak")?.description).toBe(
      "loyalty-svc retains memory at a fixed rate until OOMKilled."
    );
    expect(byId.get("booking-bad-deploy")?.description).toBe(
      "booking-svc restarts as `service.version=2.0.1-bad` with higher error rate and latency."
    );
    expect(byId.get("legacy-fares-errors")?.description).toBe(
      "legacy-fares returns 5xx for a fraction of quote/deals requests."
    );
    expect(byId.get("loyalty-memory-leak")?.expectedAlert).toBe(
      "Container memory > 80 % of limit / OOMKilled"
    );
  });
});
