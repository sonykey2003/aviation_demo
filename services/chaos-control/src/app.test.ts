import { PersistedState } from "./types";

function fakeState(): PersistedState {
  const now = new Date().toISOString();
  return {
    revision: 1,
    updatedAt: now,
    scenarios: {
      "booking-slow-sql": {
        enabled: false,
        values: { delayMs: 5000, probability: 0.5 },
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

describe("chaos-control app routes", () => {
  afterEach(() => {
    delete process.env.CHAOS_MODE;
    delete process.env.MONKEY_DOCKER_KILL;
    delete process.env.DOCKER_SOCKET_PATH;
  });

  function makeDeps(initialState: PersistedState) {
    let state = initialState;
    const store = {
      snapshot: vi.fn(() => state),
      stateView: vi.fn((runtime) => ({
        scenarios: [{ id: "booking-slow-sql", enabled: true }],
        monkey: { runtime }
      })),
      updateScenario: vi.fn(async () => {
        state = {
          ...state,
          scenarios: {
            ...state.scenarios,
            "booking-slow-sql": {
              ...state.scenarios["booking-slow-sql"],
              enabled: true
            }
          }
        };
        return state;
      }),
      resetAll: vi.fn(async () => state),
      applyPreset: vi.fn(async () => state),
      presets: vi.fn(() => []),
      setMonkeyConfig: vi.fn(async (value) => {
        state = { ...state, monkey: { ...state.monkey, config: value } };
        return state;
      }),
      setMonkeyLastKillAt: vi.fn(async () => undefined),
      addTermination: vi.fn(async () => undefined)
    };
    const effects = {
      reconcile: vi.fn(async () => undefined)
    };
    return { store, effects };
  }

  test("requires pin for mutating endpoints and applies scenario with pin", async () => {
    process.env.CHAOS_PIN = "246810";
    vi.resetModules();
    const { buildApp } = await import("./app");
    const { ErrorFeed } = await import("./errorsFeed");

    const { store, effects } = makeDeps(fakeState());

    const app = await buildApp({
      store: store as never,
      effects: effects as never,
      errorFeed: new ErrorFeed(),
      lambdaApi: { getFunctionConfig: vi.fn(), getConcurrency: vi.fn() } as never,
      k8sClient: {} as never,
      dockerClient: {} as never,
      random: () => 0.1,
      now: () => new Date("2026-12-24T00:00:00.000Z")
    });

    const denied = await app.inject({
      method: "PUT",
      url: "/api/chaos/scenarios/booking-slow-sql",
      payload: { enabled: true }
    });
    expect(denied.statusCode).toBe(403);

    const allowed = await app.inject({
      method: "PUT",
      url: "/api/chaos/scenarios/booking-slow-sql",
      headers: { "x-chaos-pin": "246810" },
      payload: { enabled: true }
    });
    expect(allowed.statusCode).toBe(200);
    expect(effects.reconcile).toHaveBeenCalled();
    expect(store.updateScenario).toHaveBeenCalledWith(
      "booking-slow-sql",
      expect.objectContaining({ values: expect.objectContaining({ delayMs: 5000 }) }),
      "unknown"
    );

    await app.close();
  });

  test("accepts chaos lab default monkey save payload", async () => {
    process.env.CHAOS_PIN = "246810";
    vi.resetModules();
    const { buildApp } = await import("./app");
    const { ErrorFeed } = await import("./errorsFeed");
    const { store, effects } = makeDeps(fakeState());

    const app = await buildApp({
      store: store as never,
      effects: effects as never,
      errorFeed: new ErrorFeed(),
      lambdaApi: { getFunctionConfig: vi.fn(), getConcurrency: vi.fn() } as never,
      k8sClient: {} as never,
      dockerClient: {} as never,
      random: () => 0.1,
      now: () => new Date("2026-12-24T00:00:00.000Z")
    });

    const response = await app.inject({
      method: "PUT",
      url: "/api/chaos/monkey",
      headers: { "x-chaos-pin": "246810" },
      payload: {
        enabled: false,
        leashed: true,
        schedule: { startHour: 9, endHour: 17, timezone: "Asia/Singapore", weekdaysOnly: true },
        meanTimeBetweenKillsMinutes: 10,
        minTimeBetweenKillsMinutes: 3,
        grouping: "app",
        targetNamespaces: ["core", "ai"],
        exceptions: ["chaos-control", "gateway", "web", "mssql", "mysql", "redpanda"]
      }
    });

    expect(response.statusCode).toBe(200);
    await app.close();
  });

  test("uses request.ip for pin rate limiting", async () => {
    process.env.CHAOS_PIN = "246810";
    vi.resetModules();
    const { buildApp } = await import("./app");
    const { ErrorFeed } = await import("./errorsFeed");
    const { store, effects } = makeDeps(fakeState());

    const app = await buildApp({
      store: store as never,
      effects: effects as never,
      errorFeed: new ErrorFeed(),
      lambdaApi: { getFunctionConfig: vi.fn(), getConcurrency: vi.fn() } as never,
      k8sClient: {} as never,
      dockerClient: {} as never,
      random: () => 0.1,
      now: () => new Date("2026-12-24T00:00:00.000Z")
    });

    for (let i = 0; i < 5; i += 1) {
      const denied = await app.inject({
        method: "POST",
        url: "/api/chaos/auth/verify",
        headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.5" },
        payload: { pin: "bad-pin" }
      });
      expect(denied.statusCode).toBe(403);
    }

    const differentClient = await app.inject({
      method: "POST",
      url: "/api/chaos/auth/verify",
      headers: { "x-forwarded-for": "198.51.100.9, 10.0.0.5" },
      payload: { pin: "bad-pin" }
    });
    expect(differentClient.statusCode).toBe(403);

    await app.close();
  });

  test("reports simulated monkey runtime when docker socket is unavailable", async () => {
    process.env.CHAOS_PIN = "246810";
    process.env.CHAOS_MODE = "compose";
    process.env.MONKEY_DOCKER_KILL = "true";
    process.env.DOCKER_SOCKET_PATH = "/definitely/missing/docker.sock";
    vi.resetModules();
    const { buildApp } = await import("./app");
    const { ErrorFeed } = await import("./errorsFeed");
    const { store, effects } = makeDeps(fakeState());

    const app = await buildApp({
      store: store as never,
      effects: effects as never,
      errorFeed: new ErrorFeed(),
      lambdaApi: { getFunctionConfig: vi.fn(), getConcurrency: vi.fn() } as never,
      k8sClient: {} as never,
      dockerClient: { listContainers: vi.fn(async () => []) } as never,
      random: () => 0.1,
      now: () => new Date("2026-12-24T00:00:00.000Z")
    });

    const stateResponse = await app.inject({ method: "GET", url: "/api/chaos/state" });
    expect(stateResponse.statusCode).toBe(200);
    expect(stateResponse.json().monkey.runtime.terminationMode).toBe("simulated");

    const monkeyResponse = await app.inject({ method: "GET", url: "/api/chaos/monkey" });
    expect(monkeyResponse.statusCode).toBe(200);
    expect(monkeyResponse.json().runtime.terminationMode).toBe("simulated");

    const candidatesResponse = await app.inject({ method: "GET", url: "/api/chaos/monkey/candidates" });
    expect(candidatesResponse.statusCode).toBe(200);
    expect(candidatesResponse.json().mode).toBe("simulated");

    await app.close();
  });
});
