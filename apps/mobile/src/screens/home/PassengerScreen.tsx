import React, { useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { useAuth } from "../../state/AuthContext";
import type { PaxType } from "../../api/types";
import type { Member } from "../../api/types";

type Props = NativeStackScreenProps<any>;

export function PassengerScreen({ route, navigation }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const { member } = useAuth();
  const [passengers, setPassengers] = useState<PassengerDraft[]>(() => buildPassengerTemplate(params, member));
  const [email, setEmail] = useState(member?.email ?? "mei.tan@example.com");
  const [phone, setPhone] = useState("+65 8000 0001");

  return (
    <Screen>
      <Card>
        <Text>Passenger details</Text>
        {passengers.map((passenger, index) => (
          <View
            key={passenger.id}
            style={{ borderWidth: 1, borderColor: "#DCD8CF", borderRadius: 8, padding: 10, gap: 6 }}
          >
            <Text style={{ fontWeight: "700" }}>
              Passenger {index + 1} ({passenger.type})
            </Text>
            <TextInput
              value={passenger.title}
              onChangeText={(title) => updatePassenger(passengers, setPassengers, passenger.id, { title })}
              placeholder="Title"
            />
            <TextInput
              value={passenger.firstName}
              onChangeText={(firstName) => updatePassenger(passengers, setPassengers, passenger.id, { firstName })}
              placeholder="First name"
            />
            <TextInput
              value={passenger.lastName}
              onChangeText={(lastName) => updatePassenger(passengers, setPassengers, passenger.id, { lastName })}
              placeholder="Last name"
            />
            <TextInput
              value={passenger.dateOfBirth}
              onChangeText={(dateOfBirth) => updatePassenger(passengers, setPassengers, passenger.id, { dateOfBirth })}
              placeholder="Date of birth YYYY-MM-DD"
            />
            <TextInput
              value={passenger.memberId ?? ""}
              onChangeText={(memberId) =>
                updatePassenger(passengers, setPassengers, passenger.id, {
                  memberId: memberId.trim() ? memberId.trim().toUpperCase() : null,
                })
              }
              placeholder="Member ID (optional)"
              autoCapitalize="characters"
            />
          </View>
        ))}
        <TextInput value={email} onChangeText={setEmail} placeholder="Email" />
        <TextInput value={phone} onChangeText={setPhone} placeholder="Phone" />
        <Button
          title="Continue to payment"
          onPress={() => {
            if (!validatePassengers(passengers)) {
              Alert.alert("Incomplete details", "Please complete all passenger names and dates of birth.");
              return;
            }
            navigation.navigate("Payment", {
              ...route.params,
              passengers: passengers.map(({ id, ...person }) => person),
              contact: { email, phone },
            });
          }}
        />
      </Card>
    </Screen>
  );
}

interface PassengerDraft {
  id: string;
  type: PaxType;
  title: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  memberId: string | null;
}

export function buildPassengerTemplate(params: Record<string, any>, member: Member | null): PassengerDraft[] {
  const adults = Number(params.adults ?? 1);
  const children = Number(params.children ?? 0);
  const infants = Number(params.infants ?? 0);
  const drafts: PassengerDraft[] = [];
  for (let index = 0; index < adults; index += 1) {
    drafts.push(defaultPassenger(`adult-${index + 1}`, "adult", index === 0, member));
  }
  for (let index = 0; index < children; index += 1) {
    drafts.push(defaultPassenger(`child-${index + 1}`, "child", false, member));
  }
  for (let index = 0; index < infants; index += 1) {
    drafts.push(defaultPassenger(`infant-${index + 1}`, "infant", false, member));
  }
  return drafts;
}

function defaultPassenger(id: string, type: PaxType, lead = false, member: Member | null = null): PassengerDraft {
  const title = type === "adult" ? (lead ? member?.title ?? "MS" : "MS") : type === "child" ? "MSTR" : "MISS";
  return {
    id,
    type,
    title,
    firstName: lead ? member?.firstName ?? "" : "",
    lastName: lead ? member?.lastName ?? "" : "",
    dateOfBirth: "",
    memberId: lead && type === "adult" ? member?.memberId ?? null : null,
  };
}

function updatePassenger(
  passengers: PassengerDraft[],
  setPassengers: React.Dispatch<React.SetStateAction<PassengerDraft[]>>,
  id: string,
  next: Partial<PassengerDraft>,
) {
  setPassengers(passengers.map((passenger) => (passenger.id === id ? { ...passenger, ...next } : passenger)));
}

function validatePassengers(passengers: PassengerDraft[]) {
  return passengers.every((passenger) =>
    Boolean(
      passenger.title.trim() &&
        passenger.firstName.trim() &&
        passenger.lastName.trim() &&
        /^\d{4}-\d{2}-\d{2}$/.test(passenger.dateOfBirth),
    ),
  );
}
