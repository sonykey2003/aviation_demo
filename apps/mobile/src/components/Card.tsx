import React from "react";
import { View } from "react-native";

import { theme } from "../theme";

export function Card({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderWidth: 1,
        borderRadius: theme.radius.md,
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
      }}
    >
      {children}
    </View>
  );
}
