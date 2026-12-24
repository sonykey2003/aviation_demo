import { PersistedState } from "./types";

function state(enabled: Record<string, boolean>): PersistedState {
  const now = new Date().toISOString();
  return {
    revision: 1,
    updatedAt: now,
    scenarios: {
      "lambda-throttle": { enabled: enabled["lambda-throttle"] ?? false, values: {}, activeSince: null, updatedAt: now, updatedBy: "test" },
      "lambda-cold-start": {
        enabled: enabled["lambda-cold-start"] ?? false,
        values: { intervalSeconds: 60, coldStartDelayMs: 1500 },
        activeSince: null,
        updatedAt: now,
        updatedBy: "test"
      },
      "booking-bad-deploy": {
        enabled: enabled["booking-bad-deploy"] ?? false,
        values: { version: "2.0.1-bad", errorRate: 0.3, extraLatencyMs: 300 },
        activeSince: null,
        updatedAt: now,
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
}

describe("effects", () => {
  test("aws mode throttle calls are invoked when enabled", async () => {
    process.env.AWS_MODE = "aws";
    vi.resetModules();
    const { Effects } = await import("./effects");
    const lambdaApi = {
      getConcurrency: vi.fn().mockResolvedValue(1),
      setThrottle: vi.fn().mockResolvedValue(undefined),
      clearThrottle: vi.fn().mockResolvedValue(undefined),
      getFunctionConfig: vi.fn().mockResolvedValue({ env: {}, lastModified: null, state: null }),
      updateEnv: vi.fn().mockResolvedValue(undefined)
    };
    const k8sClient = {
      patchDeployment: vi.fn().mockResolvedValue(undefined)
    };
    const effects = new Effects({ lambdaApi: lambdaApi as never, k8sClient: k8sClient as never });
    await effects.reconcile(state({ "lambda-throttle": true }));
    expect(lambdaApi.setThrottle).toHaveBeenCalled();
  });

  test("k8s mode bad deploy patches deployment metadata", async () => {
    process.env.CHAOS_MODE = "k8s";
    vi.resetModules();
    const { Effects } = await import("./effects");
    const lambdaApi = {
      getConcurrency: vi.fn().mockResolvedValue(null),
      setThrottle: vi.fn(),
      clearThrottle: vi.fn(),
      getFunctionConfig: vi.fn().mockResolvedValue({ env: {}, lastModified: null, state: null }),
      updateEnv: vi.fn()
    };
    const k8sClient = {
      getDeployment: vi.fn().mockResolvedValue({
        spec: {
          template: {
            metadata: {
              annotations: {
                "straits.air/chaos-version": "1.4.2"
              }
            },
            spec: {
              containers: [
                { name: "booking-svc", env: [{ name: "BASELINE_VERSION", value: "1.4.2" }] }
              ]
            }
          }
        }
      }),
      patchDeployment: vi.fn().mockResolvedValue(undefined)
    };
    const effects = new Effects({ lambdaApi: lambdaApi as never, k8sClient: k8sClient as never });
    await effects.reconcile(state({ "booking-bad-deploy": true }));
    expect(k8sClient.patchDeployment).toHaveBeenCalled();
    await effects.reconcile(state({ "booking-bad-deploy": true }));
    expect(k8sClient.patchDeployment).toHaveBeenCalledTimes(1);
  });

  test("does not trigger baseline rollout when booking bad deploy is disabled and annotation is missing", async () => {
    process.env.CHAOS_MODE = "k8s";
    vi.resetModules();
    const { Effects } = await import("./effects");
    const lambdaApi = {
      getConcurrency: vi.fn().mockResolvedValue(null),
      setThrottle: vi.fn(),
      clearThrottle: vi.fn(),
      getFunctionConfig: vi.fn().mockResolvedValue({ env: {}, lastModified: null, state: null }),
      updateEnv: vi.fn()
    };
    const k8sClient = {
      getDeployment: vi.fn().mockResolvedValue({
        spec: {
          template: {
            metadata: {
              annotations: {}
            },
            spec: {
              containers: [
                { name: "booking-svc", env: [{ name: "BASELINE_VERSION", value: "1.4.2" }] }
              ]
            }
          }
        }
      }),
      patchDeployment: vi.fn().mockResolvedValue(undefined)
    };
    const effects = new Effects({ lambdaApi: lambdaApi as never, k8sClient: k8sClient as never });
    await effects.reconcile(state({ "booking-bad-deploy": false }));
    expect(k8sClient.patchDeployment).not.toHaveBeenCalled();
  });
});
