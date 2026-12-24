import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { theme } from "../theme";

export interface SeatCell {
  seat: string;
  status: "available" | "occupied";
  type?: "window" | "middle" | "aisle";
  extraLegroom?: boolean;
}

export interface SeatRow {
  row: number;
  seats: SeatCell[];
}

type SeatRenderCell =
  | { kind: "aisle"; key: string }
  | { kind: "missing"; key: string }
  | { kind: "seat"; key: string; seat: SeatCell };

export function buildSeatRenderCells(row: SeatRow, columns: Array<string | null>): SeatRenderCell[] {
  if (!columns.length) {
    return row.seats.map((seat) => ({ kind: "seat", key: seat.seat, seat }));
  }
  return columns.map((column, index) => {
    if (column === null) {
      return { kind: "aisle", key: `${row.row}-aisle-${index}` };
    }
    const seat = row.seats.find((cell) => cell.seat === `${row.row}${column}`);
    if (!seat) {
      return { kind: "missing", key: `${row.row}-${column}` };
    }
    return { kind: "seat", key: seat.seat, seat };
  });
}

export function SeatMap({
  rows,
  columns = [],
  selected,
  takenSeats = [],
  onSelect,
}: {
  rows: SeatRow[];
  columns?: Array<string | null>;
  selected: string | null;
  takenSeats?: string[];
  onSelect: (seat: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View style={{ gap: theme.spacing.xs, paddingRight: 4 }}>
        {rows.map((row) => (
          <View key={row.row} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ width: 28, color: theme.colors.textMuted }}>{row.row}</Text>
            {buildSeatRenderCells(row, columns).map((cell) => {
              if (cell.kind === "aisle") {
                return <View key={cell.key} style={{ width: 18 }} />;
              }
              if (cell.kind === "missing") {
                return <View key={cell.key} style={{ width: 44, height: 44 }} />;
              }
              const isSelected = selected === cell.seat.seat;
              const available = cell.seat.status === "available";
              const takenByAnotherPassenger = takenSeats.includes(cell.seat.seat) && !isSelected;
              const disabled = !available || takenByAnotherPassenger;
              return (
                <Pressable
                  key={cell.key}
                  onPress={() => !disabled && onSelect(cell.seat.seat)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 4,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isSelected
                      ? theme.colors.accent
                      : disabled
                        ? theme.colors.surfaceMuted
                        : "#ffffff",
                  }}
                >
                  <Text style={{ fontSize: 12 }}>{cell.seat.seat.slice(-1)}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
