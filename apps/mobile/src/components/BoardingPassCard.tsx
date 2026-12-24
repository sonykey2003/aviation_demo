import React from "react";
import { Text, View } from "react-native";

import { theme } from "../theme";
import { Card } from "./Card";
import { QrLike } from "./QrLike";

export function BoardingPassCard({ pass }: { pass: Record<string, unknown> }) {
  const barcodeData = String(pass.barcodeData ?? "");
  return (
    <Card>
      <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>Boarding Pass</Text>
      <Text>{String(pass.passengerName ?? "")}</Text>
      <Text>
        {String(pass.flightNo ?? "")} {String(pass.origin ?? "")} → {String(pass.destination ?? "")}
      </Text>
      <Text>
        Seat {String(pass.seat ?? "")} · Gate {String(pass.gate ?? "")} · Zone {String(pass.zone ?? "")}
      </Text>
      <View style={{ alignItems: "center", marginTop: theme.spacing.sm }}>
        <QrLike data={barcodeData} />
      </View>
      <Text style={{ color: theme.colors.textMuted, fontSize: theme.typography.size.sm }}>
        Increase brightness before scanning.
      </Text>
    </Card>
  );
}
