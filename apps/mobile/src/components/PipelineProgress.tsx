import React from "react";
import { Text, View } from "react-native";

import { theme } from "../theme";

const labels = [
  "Checked in",
  "Event published (Kafka)",
  "Notification queued (SNS → SQS)",
  "Boarding pass issued (Lambda)",
];

export function PipelineProgress({ step }: { step: number }) {
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {labels.map((label, index) => {
        const done = index < step;
        const active = index === step;
        return (
          <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: done ? theme.colors.success : active ? theme.colors.info : theme.colors.surfaceMuted,
              }}
            />
            <Text style={{ color: active ? theme.colors.primary : theme.colors.text }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}
