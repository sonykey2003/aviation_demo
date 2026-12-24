import { formatDateLabel, formatLocalTime, formatMiles, formatSGD } from "../lib/format";

describe("format helpers", () => {
  it("formats SGD and miles", () => {
    expect(formatSGD(1138.18)).toBe("SGD 1,138.18");
    expect(formatMiles(92400)).toBe("92,400 miles");
  });

  it("formats local time from offset ISO without TZ conversion", () => {
    expect(formatLocalTime("2026-12-28T23:35:00+08:00")).toBe("23:35");
    expect(formatLocalTime("2026-12-29T06:15:00+00:00")).toBe("06:15");
  });

  it("formats YYYY-MM-DD labels in UTC to avoid date drift", () => {
    expect(formatDateLabel("2026-12-28")).toContain("28");
  });
});
