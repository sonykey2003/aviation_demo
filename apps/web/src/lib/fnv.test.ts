import { describe, expect, it } from "vitest";
import { fnv1a32, mulberry32 } from "./fnv";

describe("fnv1a32", () => {
  it("matches required vectors", () => {
    expect(fnv1a32("")).toBe(2166136261);
    expect(fnv1a32("K7Q2XZ")).toBe(2802742022);
    expect(fnv1a32("SX318|2026-12-28")).toBe(31329473);
    expect(fnv1a32("SX318|2026-12-28|value")).toBe(3738803164);
  });

  it("matches mulberry sequence vector", () => {
    const rng = mulberry32(fnv1a32("K7Q2XZ"));
    expect(Number(rng().toFixed(6))).toBe(0.860079);
    expect(Number(rng().toFixed(6))).toBe(0.01582);
    expect(Number(rng().toFixed(6))).toBe(0.4216);
  });
});
