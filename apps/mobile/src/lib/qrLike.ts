import { fnv1a32, mulberry32 } from "./fnv";

export type QrLikeMatrix = boolean[][];

const SIZE = 25;

function isFinderDark(y: number, x: number): boolean {
  if (y === -1 || y === 7 || x === -1 || x === 7) {
    return false;
  }
  if (y === 0 || y === 6 || x === 0 || x === 6) {
    return true;
  }
  if (y >= 2 && y <= 4 && x >= 2 && x <= 4) {
    return true;
  }
  return false;
}

function applyFinder(matrix: QrLikeMatrix, originY: number, originX: number): void {
  for (let y = -1; y <= 7; y += 1) {
    for (let x = -1; x <= 7; x += 1) {
      const ny = originY + y;
      const nx = originX + x;
      if (ny < 0 || ny >= SIZE || nx < 0 || nx >= SIZE) {
        continue;
      }
      matrix[ny][nx] = isFinderDark(y, x);
    }
  }
}

export function generateQrLikeMatrix(data: string, size = SIZE): QrLikeMatrix {
  if (size !== SIZE) {
    throw new Error("Only size 25 is supported by this demo implementation.");
  }
  const rng = mulberry32(fnv1a32(data));
  const matrix: QrLikeMatrix = [];
  for (let row = 0; row < size; row += 1) {
    const cells: boolean[] = [];
    for (let col = 0; col < size; col += 1) {
      cells.push(rng() < 0.5);
    }
    matrix.push(cells);
  }
  applyFinder(matrix, 0, 0);
  applyFinder(matrix, 0, size - 7);
  applyFinder(matrix, size - 7, 0);
  return matrix;
}
