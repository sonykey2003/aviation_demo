import React from "react";
import { Text, View } from "react-native";

import { Card } from "./Card";

export function TierCard({
  name,
  color,
  miles,
  toNext,
}: {
  name: string;
  color: string;
  miles: number;
  toNext: number | null;
}) {
  return (
    <Card>
      <View style={{ borderLeftWidth: 4, borderLeftColor: color, paddingLeft: 8 }}>
        <Text style={{ fontWeight: "700" }}>{name}</Text>
      </View>
      <Text>{miles.toLocaleString("en-SG")} miles</Text>
      <Text>{toNext ? `${toNext.toLocaleString("en-SG")} to next tier` : "Top tier unlocked"}</Text>
    </Card>
  );
}
