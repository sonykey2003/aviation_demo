import React, { useEffect, useState } from "react";
import { Alert, Pressable, Text } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { getActivity, getMe, getTrips, redeem } from "../../api/endpoints";
import type { Activity, Booking, Member } from "../../api/types";
import { brand } from "../../brand";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";
import { TierCard } from "../../components/TierCard";
import { formatMiles } from "../../lib/format";
import { useAuth } from "../../state/AuthContext";

type Props = NativeStackScreenProps<any>;

const upgradeCost: Record<string, number> = {
  premium_economy: 15000,
  business: 35000,
  first: 60000,
};

function nextCabin(cabin: string): string | null {
  if (cabin === "economy") return "premium_economy";
  if (cabin === "premium_economy") return "business";
  if (cabin === "business") return "first";
  return null;
}

export function MilesDashboardScreen({ navigation }: Props) {
  const auth = useAuth();
  const [member, setMember] = useState<Member | null>(auth.member);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [trips, setTripsData] = useState<Booking[]>([]);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    if (!auth.token) {
      navigation.navigate("MilesLogin");
      return;
    }
    void Promise.all([getMe(), getActivity(), getTrips()])
      .then(([me, act, upcoming]) => {
        setMember(me);
        setActivity(act.activity);
        setTripsData(upcoming.trips);
      })
      .catch((e: { message: string; traceId?: string }) => setError({ message: e.message, traceId: e.traceId }));
  }, [auth.token, navigation]);

  const activeMember = auth.token ? member : null;

  if (!activeMember) {
    return (
      <Screen>
        <Card>
          <Text>Sign in to view your StraitsMiles dashboard.</Text>
          <Button title="Sign in" onPress={() => navigation.navigate("MilesLogin")} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <TierCard name={activeMember.tierName} color={brand.tiers.find((t) => t.id === activeMember.tier)?.color ?? brand.colors.info} miles={activeMember.milesBalance} toNext={activeMember.tierMilesToNext} />
      {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
      <Card>
        <Text style={{ fontWeight: "700" }}>Quick actions</Text>
        <Button title="Redeem flights" onPress={() => navigation.navigate("Redeem")} />
        <Button title="Log out" onPress={() => void auth.logout()} />
      </Card>
      <Card>
        <Text style={{ fontWeight: "700" }}>Upcoming trips</Text>
        {trips.map((trip) => {
          const segment = trip.segments[0];
          const toCabin = nextCabin(String(segment?.cabin ?? ""));
          return (
            <Pressable
              key={trip.pnr}
              onPress={() => {
                if (!toCabin) {
                  return;
                }
                void redeem({ type: "upgrade", pnr: trip.pnr, toCabin })
                  .then(async () => {
                    Alert.alert("Upgrade requested", trip.pnr);
                    const [me, upcoming] = await Promise.all([getMe(), getTrips()]);
                    setMember(me);
                    setTripsData(upcoming.trips);
                  })
                  .catch((e) => Alert.alert("Upgrade failed", (e as Error).message));
              }}
            >
              <Text>
                {trip.pnr} · {String(segment?.origin)}→{String(segment?.destination)} ·{" "}
                {toCabin ? `Upgrade to ${toCabin} for ${formatMiles(upgradeCost[toCabin])}` : "No upgrade"}
              </Text>
            </Pressable>
          );
        })}
      </Card>
      <Card>
        <Text style={{ fontWeight: "700" }}>Activity</Text>
        {activity.slice(0, 10).map((item) => (
          <Text key={item.activityId}>
            {item.date} · {item.type} · {String(item.miles)}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}
