import * as config from "../config";
import { apiFetch } from "../api/client";

describe("api client", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("parses API error and falls back to X-Trace-Id", async () => {
    jest.spyOn(config, "resolveRuntimeConfig").mockResolvedValue({
      apiBaseUrl: "http://localhost:8080/api",
      otlpTracesUrl: "off",
      deploymentEnvironment: "non-prod",
    });
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: { get: (name: string) => (name === "X-Trace-Id" ? "abc123trace" : null) },
      text: async () => JSON.stringify({ error: { code: "BOOKING_NOT_FOUND", message: "no booking", status: 404 } }),
    }) as unknown as typeof globalThis.fetch;
    await expect(apiFetch("/bookings/K7Q2XZ?lastName=Tan", { screen: "Trips" })).rejects.toEqual(
      expect.objectContaining({
        status: 404,
        code: "BOOKING_NOT_FOUND",
        message: "no booking",
        traceId: "abc123trace",
      }),
    );
  });

  it("handles non-JSON error bodies and preserves HTTP status", async () => {
    jest.spyOn(config, "resolveRuntimeConfig").mockResolvedValue({
      apiBaseUrl: "http://localhost:8080/api",
      otlpTracesUrl: "off",
      deploymentEnvironment: "non-prod",
    });
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      headers: { get: (name: string) => (name === "X-Trace-Id" ? "trace-502" : null) },
      text: async () => "<html>upstream bad gateway</html>",
    }) as unknown as typeof globalThis.fetch;
    await expect(apiFetch("/bookings/K7Q2XZ?lastName=Tan", { screen: "Trips" })).rejects.toEqual(
      expect.objectContaining({
        status: 502,
        code: "INTERNAL_ERROR",
        traceId: "trace-502",
      }),
    );
  });
});
