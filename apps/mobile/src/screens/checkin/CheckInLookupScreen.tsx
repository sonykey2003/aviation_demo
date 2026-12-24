import React, { useState } from "react";
import { Alert, TextInput } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { checkinLookup } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";

type Props = NativeStackScreenProps<any>;

export function CheckInLookupScreen({ route, navigation }: Props) {
  const [pnr, setPnr] = useState(route.params?.pnr ?? "K7Q2XZ");
  const [lastName, setLastName] = useState(route.params?.lastName ?? "Tan");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  return (
    <Screen>
      <Card>
        <TextInput value={pnr} onChangeText={setPnr} placeholder="PNR" autoCapitalize="characters" />
        <TextInput value={lastName} onChangeText={setLastName} placeholder="Last name" />
        {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
        <Button
          title={loading ? "Looking up..." : "Find booking"}
          onPress={() => {
            setLoading(true);
            setError(null);
            void checkinLookup({ pnr: pnr.trim().toUpperCase(), lastName: lastName.trim(), channel: "mobile" })
              .then((result) => {
                if (result.checkinOpen === false) {
                  Alert.alert("Check-in closed", "This booking is not open for check-in.");
                  return;
                }
                navigation.navigate("SeatSelect", result);
              })
              .catch((e: { message: string; traceId?: string }) => setError({ message: e.message, traceId: e.traceId }))
              .finally(() => setLoading(false));
          }}
        />
      </Card>
    </Screen>
  );
}
