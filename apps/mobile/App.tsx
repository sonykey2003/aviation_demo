import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { resolveRuntimeConfig } from "./src/config";
import { RootTabs } from "./src/navigation/RootTabs";
import { AuthProvider } from "./src/state/AuthContext";
import { TripsProvider } from "./src/state/TripsContext";
import { initMiniTracer } from "./src/telemetry/miniTracer";

export default function App() {
  useEffect(() => {
    void resolveRuntimeConfig().then((config) => {
      initMiniTracer({
        otlpTracesUrl: config.otlpTracesUrl,
        deploymentEnvironment: config.deploymentEnvironment,
      });
    });
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <TripsProvider>
          <StatusBar style="light" />
          <RootTabs />
        </TripsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
