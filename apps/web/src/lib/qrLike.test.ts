import { describe, expect, it } from "vitest";
import { buildQrLikeMatrix, countDarkCells, matrixRowToBits } from "./qrLike";

describe("qrLike", () => {
  it("matches the required deterministic vectors", () => {
    const matrix = buildQrLikeMatrix("K7Q2XZ");
    expect(matrixRowToBits(matrix, 8)).toBe("0010010010011010011111111");
    expect(matrixRowToBits(matrix, 12)).toBe("1001110001100010001111111");
    expect(countDarkCells(matrix)).toBe(309);
  });
});
