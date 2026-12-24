import React from "react";
import Svg, { Rect } from "react-native-svg";

import { brand } from "../brand";
import { generateQrLikeMatrix } from "../lib/qrLike";

export function QrLike({ data, size = 180 }: { data: string; size?: number }) {
  const matrix = generateQrLikeMatrix(data);
  const cellSize = size / matrix.length;
  return (
    <Svg width={size} height={size}>
      <Rect x={0} y={0} width={size} height={size} fill="#ffffff" />
      {matrix.map((row, y) =>
        row.map((dark, x) =>
          dark ? (
            <Rect
              key={`${x}-${y}`}
              x={x * cellSize}
              y={y * cellSize}
              width={cellSize}
              height={cellSize}
              fill={brand.colors.primary}
            />
          ) : null,
        ),
      )}
    </Svg>
  );
}
