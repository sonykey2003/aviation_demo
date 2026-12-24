import { fnv1a32, mulberry32 } from "../lib/fnv";
import { generateQrLikeMatrix } from "../lib/qrLike";

function rowToBits(row: boolean[]): string {
  return row.map((cell) => (cell ? "1" : "0")).join("");
}

describe("fnv and qr-like helpers", () => {
  it("matches fnv1a vectors", () => {
    expect(fnv1a32("")).toBe(2166136261);
    expect(fnv1a32("K7Q2XZ")).toBe(2802742022);
    expect(fnv1a32("SX318|2026-12-28")).toBe(31329473);
    expect(fnv1a32("SX318|2026-12-28|value")).toBe(3738803164);
  });

  it("matches mulberry vector", () => {
    const rng = mulberry32(fnv1a32("K7Q2XZ"));
    expect(Number(rng().toFixed(6))).toBe(0.860079);
    expect(Number(rng().toFixed(6))).toBe(0.01582);
    expect(Number(rng().toFixed(6))).toBe(0.4216);
  });

  it("matches qr-like matrix vectors", () => {
    const matrix = generateQrLikeMatrix("K7Q2XZ");
    expect(rowToBits(matrix[8])).toBe("0010010010011010011111111");
    expect(rowToBits(matrix[12])).toBe("1001110001100010001111111");
    const darkCount = matrix.flat().filter(Boolean).length;
    expect(darkCount).toBe(309);
  });
});
