import { buildStatus } from "./status";
import { PersistedState } from "./types";

const snapshot: PersistedState = {
  revision: 1,
  updatedAt: new Date().toISOString(),
  scenarios: {
    "booking-slow-sql": {
      enabled: true,
      values: { delayMs: 2500, probability: 0.5 },
      activeSince: null,
      updatedAt: new Date().toISOString(),
      updatedBy: "test"
    }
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

describe("status aggregation", () => {
  test("reports service rows and lambda status", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        service: "service",
        version: "1.0.0",
        status: "ok",
        activeFaults: []
      })
    });
    vi.stubGlobal("fetch", fetchMock);
    const lambdaApi = {
      getFunctionConfig: vi.fn().mockResolvedValue({ lastModified: null, state: null, env: {} }),
      getConcurrency: vi.fn().mockResolvedValue(null)
    };

    const report = (await buildStatus(snapshot, lambdaApi as never, true)) as {
      services: Array<Record<string, unknown>>;
      lambda: Record<string, unknown>;
    };
    expect(report.services.length).toBeGreaterThan(0);
    expect(report.lambda).toHaveProperty("functionName");
  });
});
