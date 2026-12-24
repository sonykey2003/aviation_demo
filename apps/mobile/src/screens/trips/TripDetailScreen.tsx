import React from "react";
import { Text } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";

type Props = NativeStackScreenProps<any>;

export function TripDetailScreen({ route, navigation }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const booking = params.booking as Record<string, any>;
  const lead = booking.passengers[0];
  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: "700" }}>PNR {booking.pnr}</Text>
        <Text>{booking.segments[0]?.flightNo}</Text>
        <Text>{booking.segments[0]?.origin} → {booking.segments[0]?.destination}</Text>
        <Text>{lead?.lastName}</Text>
        <Button
          title="Check in"
          onPress={() =>
            navigation.navigate("Check-in", {
              screen: "CheckInLookup",
              params: { pnr: booking.pnr, lastName: lead?.lastName },
            })
          }
        />
      </Card>
    </Screen>
  );
}
