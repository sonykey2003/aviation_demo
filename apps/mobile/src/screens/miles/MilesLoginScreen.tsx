import React, { useState } from "react";
import { Alert, Text, TextInput } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { useAuth } from "../../state/AuthContext";

type Props = NativeStackScreenProps<any>;

export function MilesLoginScreen({ navigation }: Props) {
  const [memberId, setMemberId] = useState("SM10000001");
  const [password, setPassword] = useState("Straits2026!");
  const [loading, setLoading] = useState(false);
  const auth = useAuth();

  return (
    <Screen>
      <Card>
        <Text>Demo accounts: SM10000001..SM10000005</Text>
        <TextInput value={memberId} onChangeText={setMemberId} placeholder="Member ID" autoCapitalize="characters" />
        <TextInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
        <Button
          title={loading ? "Signing in..." : "Sign in"}
          onPress={() => {
            setLoading(true);
            void auth
              .login(memberId.trim().toUpperCase(), password)
              .then(() => navigation.navigate("MilesDashboard"))
              .catch((e) => Alert.alert("Login failed", (e as Error).message))
              .finally(() => setLoading(false));
          }}
        />
      </Card>
    </Screen>
  );
}
