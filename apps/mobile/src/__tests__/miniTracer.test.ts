import { flushMiniTracer, initMiniTracer, startClientSpan, stopMiniTracer } from "../telemetry/miniTracer";

describe("miniTracer", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
    stopMiniTracer();
  });

  it("exports OTLP JSON with required resource attrs and CLIENT error status", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;
    initMiniTracer({ otlpTracesUrl: "http://localhost:4318/v1/traces", deploymentEnvironment: "non-prod" });
    const span = await startClientSpan("GET", "http://localhost:8080/api/flights/search?x=1", "Home");
    await span.end({ statusCode: 503 });
    await flushMiniTracer();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(options.body));
    const resourceAttrs = body.resourceSpans[0].resource.attributes;
    expect(resourceAttrs.some((entry: { key: string }) => entry.key === "service.name")).toBe(true);
    expect(resourceAttrs.some((entry: { key: string }) => entry.key === "os.name")).toBe(true);
    expect(resourceAttrs.some((entry: { key: string }) => entry.key === "session.id")).toBe(false);
    const exportedSpan = body.resourceSpans[0].scopeSpans[0].spans[0];
    expect(exportedSpan.kind).toBe(3);
    expect(exportedSpan.status.code).toBe(2);
    const urlAttr = exportedSpan.attributes.find((entry: { key: string }) => entry.key === "url.full");
    expect(urlAttr.value.stringValue).toBe("http://localhost:8080/api/flights/search");
    const hostAttr = exportedSpan.attributes.find((entry: { key: string }) => entry.key === "server.address");
    expect(hostAttr.value.stringValue).toBe("localhost");
    const sessionAttr = exportedSpan.attributes.find((entry: { key: string }) => entry.key === "session.id");
    expect(sessionAttr.value.stringValue).toMatch(/^[0-9a-f]{16}$/);
    const errorType = exportedSpan.attributes.find((entry: { key: string }) => entry.key === "error.type");
    expect(errorType.value.stringValue).toBe("http_503");
  });
});
