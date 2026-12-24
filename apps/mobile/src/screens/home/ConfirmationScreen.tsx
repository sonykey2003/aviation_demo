import React from "react";
import { Text } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";

type Props = NativeStackScreenProps<any>;

export function ConfirmationScreen({ route, navigation }: Props) {
  const pnr = route.params?.pnr ?? "PENDING";
  const lastName = route.params?.lastName ?? "";

  return (
    <Screen>
      <Card>
        <Text style={{ fontSize: 24, fontWeight: "700" }}>PNR {pnr}</Text>
        <Text>Status: CONFIRMED</Text>
        <Button title="View trips" onPress={() => navigation.navigate("Trips")} />
        <Button title="Check in" onPress={() => navigation.navigate("Check-in", { screen: "CheckInLookup", params: { pnr, lastName } })} />
      </Card>
    </Screen>
  );
}
