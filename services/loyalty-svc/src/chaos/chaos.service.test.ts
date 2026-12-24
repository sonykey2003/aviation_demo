jest.mock("../telemetry", () => ({
  shutdownTelemetry: jest.fn().mockResolvedValue(undefined)
}));

import { ChaosService } from "./chaos.service";

describe("ChaosService", () => {
  test("stale flags fail open", () => {
    const service = new ChaosService();
    const mutable = service as unknown as {
      faults: Record<string, { enabled: boolean; scenario: string; params: Record<string, unknown> }>;
      lastGoodPollAt: number;
    };
    mutable.faults = {
      memoryLeak: {
        enabled: true,
        scenario: "loyalty-memory-leak",
        params: { mbPerMinute: 30 }
      }
    };
    mutable.lastGoodPollAt = Date.now() - 60_000;
    expect(service.activeFaultIds()).toEqual([]);
  });

  test("memory leak allocates and releases with fake timers", () => {
    jest.useFakeTimers();
    const service = new ChaosService();
    const mutable = service as unknown as {
      faults: Record<string, { enabled: boolean; scenario: string; params: Record<string, unknown> }>;
      lastGoodPollAt: number;
      applyMemoryLeakState: () => void;
      leakBuffers: Buffer[];
    };
    mutable.lastGoodPollAt = Date.now();
    mutable.faults = {
      memoryLeak: {
        enabled: true,
        scenario: "loyalty-memory-leak",
        params: { mbPerMinute: 30 }
      }
    };
    mutable.applyMemoryLeakState();
    jest.advanceTimersByTime(1100);
    expect(mutable.leakBuffers.length).toBeGreaterThan(0);

    mutable.faults.memoryLeak.enabled = false;
    mutable.applyMemoryLeakState();
    expect(mutable.leakBuffers).toEqual([]);
    jest.useRealTimers();
  });

  test("crashloop uses injected exit hook", async () => {
    const exitMock = jest.fn((code: number) => {
      throw new Error(`exit ${code}`);
    });
    const service = new ChaosService();
    service.exitFn = (exitMock as unknown) as (code: number) => never;
    service.sleeper = async () => undefined;
    const mutable = service as unknown as {
      faults: Record<string, { enabled: boolean; scenario: string; params: Record<string, unknown> }>;
      lastGoodPollAt: number;
      applyCrashLoopState: () => Promise<void>;
    };
    mutable.lastGoodPollAt = Date.now();
    mutable.faults = {
      crashLoop: {
        enabled: true,
        scenario: "loyalty-crashloop",
        params: { exitCode: 9, delayMs: 1 }
      }
    };
    await expect(mutable.applyCrashLoopState()).rejects.toThrow("exit 9");
    expect(exitMock).toHaveBeenCalledWith(9);
  });
});
