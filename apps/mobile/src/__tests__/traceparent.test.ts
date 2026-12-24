import { createTraceparent } from "../telemetry/traceparent";

describe("traceparent", () => {
  it("creates valid unique traceparent values", async () => {
    const a = await createTraceparent();
    const b = await createTraceparent();
    expect(a.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(b.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(a.traceId).not.toBe("0".repeat(32));
    expect(a.spanId).not.toBe("0".repeat(16));
    expect(a.traceparent).not.toBe(b.traceparent);
  });
});
