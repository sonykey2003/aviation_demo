import React, { useState } from "react";
import { Alert, TextInput } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { getBooking } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { useTrips } from "../../state/TripsContext";

type Props = NativeStackScreenProps<any>;

export function AddTripScreen({ navigation }: Props) {
  const [pnr, setPnr] = useState("K7Q2XZ");
  const [lastName, setLastName] = useState("Tan");
  const [loading, setLoading] = useState(false);
  const { addTrip } = useTrips();

  return (
    <Screen>
      <Card>
        <TextInput value={pnr} onChangeText={setPnr} placeholder="PNR" autoCapitalize="characters" />
        <TextInput value={lastName} onChangeText={setLastName} placeholder="Last name" />
        <Button
          title={loading ? "Adding..." : "Add trip"}
          onPress={() => {
            setLoading(true);
            void getBooking(pnr.trim().toUpperCase(), lastName.trim())
              .then(async () => {
                await addTrip({ pnr: pnr.trim().toUpperCase(), lastName: lastName.trim() });
                navigation.goBack();
              })
              .catch((e) => Alert.alert("Lookup failed", (e as Error).message))
              .finally(() => setLoading(false));
          }}
        />
      </Card>
    </Screen>
  );
}
