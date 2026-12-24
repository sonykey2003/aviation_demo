import React, { useEffect, useState } from "react";
import { Alert, Text, TextInput } from "react-native";

import { resolveRuntimeConfig, setApiBaseUrlOverride } from "../../config";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { getSessionId } from "../../telemetry/session";

export function SettingsScreen() {
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [otlp, setOtlp] = useState("");
  const [sessionId, setSessionId] = useState("");

  useEffect(() => {
    void (async () => {
      const cfg = await resolveRuntimeConfig();
      setApiBaseUrl(cfg.apiBaseUrl);
      setOtlp(cfg.otlpTracesUrl);
      setSessionId(await getSessionId());
    })();
  }, []);

  return (
    <Screen>
      <Card>
        <Text>API base URL</Text>
        <TextInput value={apiBaseUrl} onChangeText={setApiBaseUrl} autoCapitalize="none" />
        <Button
          title="Save"
          onPress={() => {
            if (!/^https?:\/\/.+\/api$/.test(apiBaseUrl)) {
              Alert.alert("Invalid URL", "Use http(s)://.../api");
              return;
            }
            void setApiBaseUrlOverride(apiBaseUrl);
            Alert.alert("Saved", "Restart app to apply fully.");
          }}
        />
      </Card>
      <Card>
        <Text>OTLP traces URL: {otlp}</Text>
        <Text>Session ID: {sessionId}</Text>
        <Text>App version: 1.0.0</Text>
      </Card>
    </Screen>
  );
}
