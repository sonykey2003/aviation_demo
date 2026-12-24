import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import * as telemetry from "../telemetry";
import { resetRuntimeConfigForTests } from "../config/runtimeConfig";

describe("apiFetch", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetRuntimeConfigForTests();
    (window as any).__STRAITS_CONFIG__ = { apiBaseUrl: "/api" };
  });

  it("adds traceparent header", async () => {
    const end = vi.fn();
    vi.spyOn(telemetry, "startClientSpan").mockReturnValue({
      traceparent: "00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01",
      traceId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      end
    });
    const fetchMock = vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    await apiFetch("/airports");
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.traceparent).toBe("00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01");
  });

  it("parses structured errors and falls back trace id from header", async () => {
    vi.spyOn(telemetry, "startClientSpan").mockReturnValue({
      traceparent: "00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01",
      traceId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      end: vi.fn()
    });
    vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "BOOKING_NOT_FOUND",
            message: "missing",
            status: 404,
            traceId: "",
            service: "booking-svc",
            chaos: null,
            details: null
          }
        }),
        { status: 404, headers: { "X-Trace-Id": "1234567890abcdef1234567890abcdef" } }
      )
    );
    await expect(apiFetch("/bookings/ABC123")).rejects.toMatchObject({
      code: "BOOKING_NOT_FOUND",
      traceId: "1234567890abcdef1234567890abcdef"
    });
  });

  it("times out with ApiError", async () => {
    vi.spyOn(telemetry, "startClientSpan").mockReturnValue({
      traceparent: "00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01",
      traceId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      end: vi.fn()
    });
    vi.spyOn(window, "fetch").mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }) as Promise<Response>
    );
    const promise = apiFetch("/slow", { timeoutMs: 10 });
    await expect(promise).rejects.toMatchObject({ code: "UPSTREAM_TIMEOUT", status: 504 });
  });

  it("falls back to the client span trace id when error trace id is empty and no header exists", async () => {
    vi.spyOn(telemetry, "startClientSpan").mockReturnValue({
      traceparent: "00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01",
      traceId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      end: vi.fn()
    });
    vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "INTERNAL_ERROR",
            message: "boom",
            status: 500,
            traceId: "",
            service: "booking-svc",
            chaos: null,
            details: null
          }
        }),
        { status: 500 }
      )
    );
    await expect(apiFetch("/bookings/ABC123")).rejects.toMatchObject({
      traceId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    });
  });
});
