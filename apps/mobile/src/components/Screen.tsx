import React from "react";
import { ScrollView } from "react-native";
import { useRoute } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import { theme } from "../theme";
import { trackScreenView } from "../telemetry/miniTracer";

export function Screen({ children }: { children: React.ReactNode }) {
  const route = useRoute();
  React.useEffect(() => {
    void trackScreenView(route.name);
  }, [route.name]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.surfaceWarm }}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>{children}</ScrollView>
    </SafeAreaView>
  );
}
