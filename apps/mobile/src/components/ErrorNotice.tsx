import React from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { theme } from "../theme";

export function ErrorNotice({ message, traceId }: { message: string; traceId?: string }) {
  const short = traceId ? traceId.slice(0, 8) : "";
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.danger,
        backgroundColor: "#fff6f6",
        borderRadius: theme.radius.md,
        padding: theme.spacing.md,
        gap: 6,
      }}
    >
      <Text style={{ color: theme.colors.danger, fontWeight: "700" }}>{message}</Text>
      {traceId ? (
        <>
          <Pressable onPress={() => Alert.alert("Trace reference", traceId)}>
            <Text style={{ color: theme.colors.primary }}>Trace {short}</Text>
          </Pressable>
          <Text selectable style={{ color: theme.colors.textMuted }}>
            {traceId}
          </Text>
        </>
      ) : null}
    </View>
  );
}
