import { describe, expect, it } from "vitest";
import { createTraceparent } from "./traceparent";

describe("traceparent", () => {
  it("uses expected format and non-zero ids", () => {
    const first = createTraceparent();
    expect(first.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(first.traceId).not.toBe("0".repeat(32));
    expect(first.spanId).not.toBe("0".repeat(16));
  });

  it("generates unique values", () => {
    const values = new Set(Array.from({ length: 10 }, () => createTraceparent().traceparent));
    expect(values.size).toBe(10);
  });
});
