import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setChaosPin } from "../../lib/storage";
import { applyPreset, unleashMonkey, updateMonkey, updateScenario } from "./chaosApi";

describe("chaosApi mutation headers", () => {
  let fetchMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setChaosPin("246810");
    fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response("{}", { status: 200, headers: { "Content-Type": "application/json", "X-Trace-Id": "4bf92f3577b34da6a3ce929d0e0e4736" } })
      )
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends X-Chaos-Pin and X-Chaos-Actor on updateScenario", async () => {
    await updateScenario("gateway-latency-errors", { params: { statusCode: 500 } });
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = request.headers as Record<string, string>;
    expect(headers["X-Chaos-Pin"]).toBe("246810");
    expect(headers["X-Chaos-Actor"]).toBe("chaos-lab");
  });

  it("sends mutation headers on preset, monkey update and unleash", async () => {
    await applyPreset("p4-apm");
    await updateMonkey({
      enabled: false,
      leashed: true,
      schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
      meanTimeBetweenKillsMinutes: 10,
      minTimeBetweenKillsMinutes: 3,
      grouping: "app",
      targetNamespaces: ["core"],
      exceptions: ["chaos-control"]
    });
    await unleashMonkey({ service: null, namespace: null, dryRun: true });

    const calls = fetchMock.mock.calls;
    for (const call of calls) {
      const request = call[1] as RequestInit;
      const headers = request.headers as Record<string, string>;
      expect(headers["X-Chaos-Pin"]).toBe("246810");
      expect(headers["X-Chaos-Actor"]).toBe("chaos-lab");
    }
  });
});
