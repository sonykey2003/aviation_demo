import { ApiError } from "./http";

describe("pin verification", () => {
  test("supports missing, wrong and correct pin checks", async () => {
    vi.resetModules();
    process.env.CHAOS_PIN = "246810";
    const { verifyPin } = await import("./pin");

    expect(() => verifyPin(undefined, "127.0.0.1")).toThrow();
    expect(() => verifyPin("123456", "127.0.0.1")).toThrow();
    expect(() => verifyPin("246810", "127.0.0.1")).not.toThrow();
  });

  test("returns configured error when chaos pin missing", async () => {
    vi.resetModules();
    process.env.CHAOS_PIN = "";
    const { verifyPin } = await import("./pin");
    try {
      verifyPin("123456", "127.0.0.1");
    } catch (error) {
      expect((error as ApiError).status).toBe(503);
      expect((error as ApiError).code).toBe("CHAOS_PIN_NOT_CONFIGURED");
    }
  });

  test("rate limits after repeated failures", async () => {
    vi.resetModules();
    process.env.CHAOS_PIN = "246810";
    const { verifyPin } = await import("./pin");
    for (let i = 0; i < 5; i += 1) {
      expect(() => verifyPin("000000", "10.0.0.1")).toThrow();
    }
    try {
      verifyPin("000000", "10.0.0.1");
    } catch (error) {
      expect((error as ApiError).status).toBe(429);
    }
  });
});
