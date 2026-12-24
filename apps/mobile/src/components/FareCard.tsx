import React from "react";
import { Text, View } from "react-native";

import type { Fare } from "../api/types";
import { formatMiles, formatSGD } from "../lib/format";
import { theme } from "../theme";
import { Card } from "./Card";

export function FareCard({ fare }: { fare: Fare }) {
  return (
    <Card>
      <Text style={{ fontWeight: "700", color: theme.colors.primary }}>{fare.fareName}</Text>
      <Text>
        {fare.milesRequired ? `${formatMiles(fare.milesRequired)} + ${formatSGD(fare.price)} taxes` : formatSGD(fare.price)}
      </Text>
      <View>
        <Text style={{ color: theme.colors.textMuted }}>Baggage {fare.baggageKg}kg · Seats left {fare.seatsLeft}</Text>
      </View>
    </Card>
  );
}
