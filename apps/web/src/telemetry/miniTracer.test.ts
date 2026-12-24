import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  flushQueue,
  initMiniTracer,
  resetMiniTracerForTests,
  startClientSpan
} from "./miniTracer";
import { resetRuntimeConfigForTests } from "../config/runtimeConfig";

describe("miniTracer", () => {
  beforeEach(() => {
    resetMiniTracerForTests();
    resetRuntimeConfigForTests();
    vi.restoreAllMocks();
  });

  it("exports OTLP JSON with expected shape and strips query strings", async () => {
    (window as any).__STRAITS_CONFIG__ = {
      otlpTracesUrl: "/otlp/v1/traces",
      deploymentEnvironment: "non-prod",
      serviceVersion: "1.0.0"
    };
    const fetchMock = vi.spyOn(window, "fetch").mockResolvedValue(
      new Response("{}", { status: 200 })
    );
    initMiniTracer();
    const span = startClientSpan("GET", "https://demo.local/api/flights/search?foo=bar", "/booking/search");
    span.end(503);
    await flushQueue();
    expect(fetchMock).toHaveBeenCalled();
    const request = fetchMock.mock.calls[0];
    const body = JSON.parse(String(request[1]?.body));
    const sentSpan = body.resourceSpans[0].scopeSpans[0].spans[0];
    expect(sentSpan.kind).toBe(3);
    expect(sentSpan.status.code).toBe(2);
    const attrs = Object.fromEntries(
      sentSpan.attributes.map((item: any) => [item.key, Object.values(item.value)[0]])
    );
    expect(attrs["url.full"]).toBe("https://demo.local/api/flights/search");
  });

  it("flushes when queue reaches 20 spans", async () => {
    (window as any).__STRAITS_CONFIG__ = { otlpTracesUrl: "/otlp/v1/traces" };
    const fetchMock = vi.spyOn(window, "fetch").mockResolvedValue(
      new Response("{}", { status: 200 })
    );
    initMiniTracer();
    for (let i = 0; i < 20; i += 1) {
      const span = startClientSpan("GET", `/api/test/${i}`, "/");
      span.end(200);
    }
    await flushQueue();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("disables export when URL is empty", async () => {
    (window as any).__STRAITS_CONFIG__ = { otlpTracesUrl: "" };
    const fetchMock = vi.spyOn(window, "fetch").mockResolvedValue(
      new Response("{}", { status: 200 })
    );
    initMiniTracer();
    const span = startClientSpan("GET", "/api/disabled", "/");
    span.end(200);
    await flushQueue();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
