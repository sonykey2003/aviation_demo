import React from "react";
import { Pressable, Text } from "react-native";

import { theme } from "../theme";

export function Button({
  title,
  onPress,
  disabled,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={{
        minHeight: 44,
        borderRadius: theme.radius.md,
        backgroundColor: disabled ? theme.colors.surfaceMuted : theme.colors.accent,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
      }}
    >
      <Text style={{ color: theme.colors.primaryDark, fontWeight: "700" }}>{title}</Text>
    </Pressable>
  );
}
