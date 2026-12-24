import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { getBooking, getTrips } from "../../api/endpoints";
import type { Booking } from "../../api/types";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";
import { useAuth } from "../../state/AuthContext";
import { useTrips } from "../../state/TripsContext";

type Props = NativeStackScreenProps<any>;

export function TripsScreen({ navigation }: Props) {
  const { trips } = useTrips();
  const { member } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const fromSaved = await Promise.all(trips.map((trip) => getBooking(trip.pnr, trip.lastName).catch(() => null)));
        const fromMember = member ? await getTrips().then((r) => r.trips).catch(() => []) : [];
        const merged = [...fromSaved.filter(Boolean), ...fromMember] as Booking[];
        const unique = Array.from(new Map(merged.map((b) => [b.pnr, b])).values());
        setBookings(unique);
      } catch (e) {
        setError({ message: (e as Error).message });
      }
    })();
  }, [trips, member]);

  return (
    <Screen>
      <Button title="Add trip by PNR" onPress={() => navigation.navigate("AddTrip")} />
      {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
      {bookings.map((booking) => (
        <Pressable key={booking.pnr} onPress={() => navigation.navigate("TripDetail", { booking })}>
          <Card>
            <Text style={{ fontWeight: "700" }}>{booking.pnr}</Text>
            <Text>{booking.segments[0]?.origin} → {booking.segments[0]?.destination}</Text>
            <Text>{booking.passengers[0]?.lastName}</Text>
          </Card>
        </Pressable>
      ))}
      {!bookings.length ? (
        <View>
          <Text>No trips yet.</Text>
        </View>
      ) : null}
    </Screen>
  );
}
