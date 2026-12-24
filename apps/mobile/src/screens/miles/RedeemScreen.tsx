import React, { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { redeem, searchFlights } from "../../api/endpoints";
import type { Fare, FlightOption, Member, PaxType } from "../../api/types";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { FareCard } from "../../components/FareCard";
import { Screen } from "../../components/Screen";
import { useAuth } from "../../state/AuthContext";
import { useTrips } from "../../state/TripsContext";

type Props = NativeStackScreenProps<any>;
export interface RedemptionPassengerDraft {
  id: string;
  type: PaxType;
  title: "MR" | "MS" | "MRS" | "MSTR" | "MISS" | "DR";
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  memberId: string | null;
}

export function buildRedeemPassengerDrafts(
  adults: number,
  children: number,
  member: Member,
  existing: RedemptionPassengerDraft[] = [],
) {
  const drafts: RedemptionPassengerDraft[] = [];
  for (let index = 0; index < adults; index += 1) {
    const id = `adult-${index + 1}`;
    const saved = existing.find((passenger) => passenger.id === id);
    if (saved) {
      drafts.push(saved);
      continue;
    }
    drafts.push({
      id,
      type: "adult",
      title: index === 0 ? (member.title as RedemptionPassengerDraft["title"]) : "MS",
      firstName: index === 0 ? member.firstName : "",
      lastName: index === 0 ? member.lastName : "",
      dateOfBirth: "",
      memberId: index === 0 ? member.memberId : null,
    });
  }
  for (let index = 0; index < children; index += 1) {
    const id = `child-${index + 1}`;
    const saved = existing.find((passenger) => passenger.id === id);
    drafts.push(
      saved ?? {
        id,
        type: "child",
        title: "MSTR",
        firstName: "",
        lastName: "",
        dateOfBirth: "",
        memberId: null,
      },
    );
  }
  return drafts;
}

export function validateRedeemPassengerDrafts(passengers: RedemptionPassengerDraft[]) {
  return passengers.every((passenger) =>
    Boolean(
      passenger.title.trim() &&
        passenger.firstName.trim() &&
        passenger.lastName.trim() &&
        /^\d{4}-\d{2}-\d{2}$/.test(passenger.dateOfBirth),
    ),
  );
}

export function RedeemScreen({ navigation }: Props) {
  const auth = useAuth();
  const { addTrip } = useTrips();
  const [from, setFrom] = useState("SIN");
  const [to, setTo] = useState("LHR");
  const [date, setDate] = useState(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(new Date()));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<FlightOption[]>([]);
  const [selected, setSelected] = useState<{ flight: FlightOption; fare: Fare } | null>(null);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [passengerDrafts, setPassengerDrafts] = useState<RedemptionPassengerDraft[]>([]);

  const member = auth.member;

  useEffect(() => {
    if (!member) {
      setPassengerDrafts([]);
      return;
    }
    setPassengerDrafts((current) => buildRedeemPassengerDrafts(adults, children, member, current));
  }, [adults, children, member]);

  if (!member) {
    return (
      <Screen>
        <Card>
          <Text>Sign in to redeem StraitsMiles awards.</Text>
          <Button title="Sign in" onPress={() => navigation.navigate("MilesLogin")} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: "700" }}>Award redemption</Text>
        <Text>
          {member.firstName} {member.lastName} ({member.memberId})
        </Text>
        <TextInput value={from} onChangeText={(value) => setFrom(value.toUpperCase())} placeholder="From (IATA)" autoCapitalize="characters" />
        <TextInput value={to} onChangeText={(value) => setTo(value.toUpperCase())} placeholder="To (IATA)" autoCapitalize="characters" />
        <TextInput value={date} onChangeText={setDate} placeholder="Date YYYY-MM-DD" autoCapitalize="none" />
        <Text>Adults: {adults}</Text>
        <Text>Children: {children}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            title="Adults -"
            onPress={() =>
              setAdults((value) => {
                return Math.max(1, value - 1);
              })
            }
          />
          <Button
            title="Adults +"
            onPress={() =>
              setAdults((value) => {
                const next = Math.min(9 - children, value + 1);
                return next;
              })
            }
          />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            title="Children -"
            onPress={() =>
              setChildren((value) => {
                return Math.max(0, value - 1);
              })
            }
          />
          <Button
            title="Children +"
            onPress={() =>
              setChildren((value) => {
                const next = Math.min(9 - adults, value + 1);
                return next;
              })
            }
            disabled={adults + children >= 9}
          />
        </View>
        {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
        <Button
          title={loading ? "Searching..." : "Search awards"}
          onPress={() => {
            setLoading(true);
            setError(null);
            setSelected(null);
            void searchFlights({
              from: from.toUpperCase(),
              to: to.toUpperCase(),
              date,
              cabin: "economy",
              adults,
              children,
              infants: 0,
              redeem: true,
            })
              .then((result) => setResults(result.flights))
              .catch((e: { message: string; traceId?: string }) => setError({ message: e.message, traceId: e.traceId }))
              .finally(() => setLoading(false));
          }}
        />
      </Card>
      {results.map((flight) => (
        <Card key={flight.flightId}>
          <Text style={{ fontWeight: "700" }}>
            {flight.flightNo} · {flight.origin}→{flight.destination}
          </Text>
          {flight.fares
            .filter((fare) => fare.milesRequired !== null)
            .map((fare) => (
              <View key={`${flight.flightId}-${fare.fareFamily}`} style={{ gap: 6 }}>
                <FareCard fare={fare} />
                <Button title="Select" onPress={() => setSelected({ flight, fare })} />
              </View>
            ))}
        </Card>
      ))}
      {selected ? (
        <Card>
          <Text style={{ fontWeight: "700" }}>Confirm redemption</Text>
          <Text>
            {selected.flight.flightNo} · {selected.fare.cabin} · {selected.fare.fareFamily}
          </Text>
          <Text>
            Expected miles: {(selected.fare.milesRequired ?? 0) * (adults + children)}
          </Text>
          <View style={{ gap: 8 }}>
            <Text style={{ fontWeight: "700" }}>Passenger details</Text>
            {passengerDrafts.map((passenger, index) => (
              <View
                key={passenger.id}
                style={{ borderWidth: 1, borderColor: "#DCD8CF", borderRadius: 8, padding: 8, gap: 6 }}
              >
                <Text>
                  Passenger {index + 1} ({passenger.type})
                </Text>
                <TextInput
                  value={passenger.title}
                  onChangeText={(title) =>
                    setPassengerDrafts((current) =>
                      current.map((item) => (item.id === passenger.id ? { ...item, title: title as RedemptionPassengerDraft["title"] } : item)),
                    )
                  }
                  placeholder="Title"
                />
                <TextInput
                  value={passenger.firstName}
                  onChangeText={(firstName) =>
                    setPassengerDrafts((current) =>
                      current.map((item) => (item.id === passenger.id ? { ...item, firstName } : item)),
                    )
                  }
                  placeholder="First name"
                />
                <TextInput
                  value={passenger.lastName}
                  onChangeText={(lastName) =>
                    setPassengerDrafts((current) =>
                      current.map((item) => (item.id === passenger.id ? { ...item, lastName } : item)),
                    )
                  }
                  placeholder="Last name"
                />
                <TextInput
                  value={passenger.dateOfBirth}
                  onChangeText={(dateOfBirth) =>
                    setPassengerDrafts((current) =>
                      current.map((item) => (item.id === passenger.id ? { ...item, dateOfBirth } : item)),
                    )
                  }
                  placeholder="Date of birth YYYY-MM-DD"
                />
              </View>
            ))}
          </View>
          <Button
            title={loading ? "Submitting..." : "Redeem"}
            disabled={loading}
            onPress={() => {
              if (!validateRedeemPassengerDrafts(passengerDrafts)) {
                setError({ message: "Please complete all passenger names and dates of birth." });
                return;
              }
              setLoading(true);
              setError(null);
              void redeem({
                type: "award-flight",
                segments: [
                  {
                    flightNo: selected.flight.flightNo,
                    date,
                    origin: selected.flight.origin,
                    destination: selected.flight.destination,
                    cabin: selected.fare.cabin,
                    fareFamily: selected.fare.fareFamily,
                  },
                ],
                expectedMiles: (selected.fare.milesRequired ?? 0) * (adults + children),
                passengers: passengerDrafts.map(({ id: _id, ...passenger }) => passenger),
                contact: { email: member.email, phone: "+65 8000 0001" },
                channel: "mobile",
              })
                .then((result) => {
                  if (result.booking?.pnr) {
                    void addTrip({ pnr: result.booking.pnr, lastName: member.lastName });
                  }
                  navigation.navigate("Confirmation", {
                    pnr: result.pnr,
                    lastName: member.lastName,
                    payload: result,
                  });
                })
                .catch((e: { message: string; traceId?: string }) => {
                  setError({ message: e.message, traceId: e.traceId });
                })
                .finally(() => setLoading(false));
            }}
          />
        </Card>
      ) : null}
      <Card>
        <Text>Quick route presets</Text>
        <Button
          title="SIN → LHR"
          onPress={() => {
            setFrom("SIN");
            setTo("LHR");
          }}
        />
        <Button
          title="SIN → BKK"
          onPress={() => {
            setFrom("SIN");
            setTo("BKK");
          }}
        />
      </Card>
    </Screen>
  );
}
