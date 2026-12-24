import { fnv1a32, mulberry32 } from "./fnv";

export function buildQrLikeMatrix(data: string, size = 25): boolean[][] {
  const rng = mulberry32(fnv1a32(data));
  const matrix = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => rng() < 0.5)
  );
  const origins: Array<[number, number]> = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0]
  ];
  for (const [oy, ox] of origins) {
    for (let y = -1; y <= 7; y += 1) {
      for (let x = -1; x <= 7; x += 1) {
        const row = oy + y;
        const col = ox + x;
        if (row < 0 || col < 0 || row >= size || col >= size) {
          continue;
        }
        const isRing = y === -1 || y === 7 || x === -1 || x === 7;
        const isOuter = y === 0 || y === 6 || x === 0 || x === 6;
        const isInner = y >= 2 && y <= 4 && x >= 2 && x <= 4;
        matrix[row][col] = isOuter || isInner;
        if (isRing) {
          matrix[row][col] = false;
        }
      }
    }
  }
  return matrix;
}

export function matrixRowToBits(matrix: boolean[][], row: number): string {
  return matrix[row].map((cell) => (cell ? "1" : "0")).join("");
}

export function countDarkCells(matrix: boolean[][]): number {
  let total = 0;
  for (const row of matrix) {
    for (const cell of row) {
      if (cell) total += 1;
    }
  }
  return total;
}
