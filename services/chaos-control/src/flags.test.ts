import { projectFlags, versionOverride } from "./flags";
import { PersistedState } from "./types";

function state(): PersistedState {
  const now = new Date().toISOString();
  return {
    revision: 42,
    updatedAt: now,
    scenarios: {
      "booking-slow-sql": { enabled: true, values: { delayMs: 2500, probability: 0.5 }, activeSince: now, updatedAt: now, updatedBy: "test" },
      "booking-bad-deploy": { enabled: true, values: { version: "2.0.1-bad", errorRate: 0.3, extraLatencyMs: 300 }, activeSince: now, updatedAt: now, updatedBy: "test" }
    } as PersistedState["scenarios"],
    monkey: {
      config: {
        enabled: false,
        leashed: true,
        schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
        meanTimeBetweenKillsMinutes: 10,
        minTimeBetweenKillsMinutes: 3,
        grouping: "app",
        targetNamespaces: ["core", "ai"],
        exceptions: []
      },
      lastKillAt: null
    },
    terminations: []
  };
}

describe("flags projection", () => {
  test("includes all service flags and defaults", () => {
    const projection = projectFlags(state(), "booking-svc") as {
      faults: Record<string, { enabled: boolean }>;
    };
    expect(Object.keys(projection.faults).sort()).toEqual(["badDeploy", "slowSql"]);
    expect(projection.faults.slowSql.enabled).toBe(true);
    expect(projection.faults.badDeploy.enabled).toBe(true);
  });

  test("unknown service returns empty faults", () => {
    const projection = projectFlags(state(), "unknown") as { faults: Record<string, unknown> };
    expect(projection.faults).toEqual({});
  });

  test("version override text follows bad deploy state", () => {
    const withOverride = versionOverride(state(), "booking-svc");
    expect(withOverride).toBe("2.0.1-bad");
    const noOverride = versionOverride(state(), "gateway");
    expect(noOverride).toBe("");
  });
});
