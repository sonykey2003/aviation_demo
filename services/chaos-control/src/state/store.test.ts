import { rm } from "node:fs/promises";
import { join } from "node:path";
import { PRESETS } from "../presets";

describe("ChaosStore", () => {
  const statePath = join(process.cwd(), ".cache", "chaos-state-test.json");

  beforeEach(async () => {
    await rm(statePath, { force: true });
    process.env.CHAOS_STATE_FILE = statePath;
    vi.resetModules();
  });

  test("resets and applies presets", async () => {
    const { ChaosStore } = await import("./store");
    const store = new ChaosStore();
    await store.init();

    const preset = PRESETS.find((item) => item.id === "p4-apm");
    expect(preset).toBeDefined();
    await store.applyPreset(preset!, "test");
    const afterPreset = store.snapshot();
    expect(afterPreset.scenarios["booking-slow-sql"].enabled).toBe(true);

    const snapshotBeforeReset = store.snapshot();
    snapshotBeforeReset.monkey.config.enabled = true;
    await store.setMonkeyConfig(snapshotBeforeReset.monkey.config);
    await store.setMonkeyLastKillAt("2026-12-24T00:00:00.000Z");
    await store.resetAll("test");
    const afterReset = store.snapshot();
    expect(afterReset.scenarios["booking-slow-sql"].enabled).toBe(false);
    expect(afterReset.monkey.config.enabled).toBe(false);
    expect(afterReset.monkey.lastKillAt).toBe("2026-12-24T00:00:00.000Z");
  });

  test("limits persisted terminations to 200", async () => {
    const { ChaosStore } = await import("./store");
    const store = new ChaosStore();
    await store.init();

    for (let i = 0; i < 205; i += 1) {
      await store.addTermination({
        id: `t_${i}`,
        time: new Date().toISOString(),
        trigger: "manual",
        grouping: "app",
        namespace: "core",
        service: "loyalty-svc",
        pod: "pod-1",
        mode: "simulated",
        result: "simulated",
        reason: "test",
        traceId: null
      });
    }

    expect(store.snapshot().terminations).toHaveLength(200);
  });
});
