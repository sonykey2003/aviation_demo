import { scheduleTick } from "./scheduler";

const config = {
  enabled: true,
  leashed: false,
  schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
  meanTimeBetweenKillsMinutes: 10,
  minTimeBetweenKillsMinutes: 3,
  grouping: "app" as const,
  targetNamespaces: ["core", "ai"],
  exceptions: []
};

describe("monkey scheduler", () => {
  test("respects leashed dry-run mode", async () => {
    const outcome = await scheduleTick({
      mode: "simulated",
      config,
      lastKillAt: null,
      trigger: "manual",
      dryRun: true,
      pods: [
        {
          namespace: "core",
          service: "loyalty-svc",
          name: "loyalty-svc-sim",
          phase: "Running",
          startedAt: null,
          restarts: 0
        }
      ],
      clients: {},
      deps: {
        now: () => new Date("2026-12-24T02:00:00.000Z"),
        random: () => 0
      },
      ignoreScheduleAndMinTime: true
    });
    expect(outcome.record?.result).toBe("would-terminate");
  });

  test("returns skipped when no eligible target", async () => {
    const outcome = await scheduleTick({
      mode: "simulated",
      config,
      lastKillAt: null,
      trigger: "manual",
      dryRun: false,
      pods: [],
      clients: {},
      deps: {
        now: () => new Date("2026-12-24T02:00:00.000Z"),
        random: () => 0
      },
      ignoreScheduleAndMinTime: true
    });
    expect(outcome.record?.result).toBe("skipped");
  });
});
