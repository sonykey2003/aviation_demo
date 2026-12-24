import { trace, type Span } from "@opentelemetry/api";
import { currentTrace } from "./trace";

describe("currentTrace", () => {
  test("returns empty IDs when active span context is invalid", () => {
    const spy = jest.spyOn(trace, "getActiveSpan").mockReturnValue({
      spanContext: () => ({
        traceId: "00000000000000000000000000000000",
        spanId: "0000000000000000",
        traceFlags: 1
      })
    } as unknown as Span);

    expect(currentTrace()).toEqual({ traceId: "", spanId: "" });
    spy.mockRestore();
  });
});
