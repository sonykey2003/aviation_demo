import React, { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { completeCheckin, getSeatmap } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";
import { SeatMap } from "../../components/SeatMap";

type Props = NativeStackScreenProps<any>;
type SeatAssignment = { passengerId: string; seat: string };

export function hasDuplicateSeats(assignments: SeatAssignment[]) {
  const seats = assignments.map((assignment) => assignment.seat);
  return new Set(seats).size !== seats.length;
}

export function isSeatTakenByAnotherPassenger(
  seatsByPassengerId: Record<string, string>,
  activePassengerId: string,
  seat: string,
) {
  return Object.entries(seatsByPassengerId).some(
    ([passengerId, assignedSeat]) => passengerId !== activePassengerId && assignedSeat === seat,
  );
}

export function SeatSelectScreen({ route, navigation }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const [rows, setRows] = useState<Array<{ row: number; seats: Array<{ seat: string; status: "available" | "occupied"; type: "window" | "middle" | "aisle"; extraLegroom: boolean }> }>>([]);
  const [columns, setColumns] = useState<Array<string | null>>([]);
  const [seatsByPassengerId, setSeatsByPassengerId] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const pnr = String(params.pnr ?? "");
  const sessionId = String(params.sessionId ?? "");
  const passengers = ((params.passengers as Array<Record<string, unknown>>) ?? []).map((passenger) => ({
    passengerId: String(passenger.passengerId ?? ""),
    firstName: String(passenger.firstName ?? ""),
    lastName: String(passenger.lastName ?? ""),
    checkedIn: Boolean(passenger.checkedIn),
    seat: passenger.seat ? String(passenger.seat) : null,
  }));
  const availablePassengers = passengers.filter((passenger) => !passenger.checkedIn);
  const defaultPassengerIds = availablePassengers.map((passenger) => passenger.passengerId);
  const [selectedPassengerIds, setSelectedPassengerIds] = useState<string[]>(defaultPassengerIds);
  const [activePassengerId, setActivePassengerId] = useState<string | null>(defaultPassengerIds[0] ?? null);

  useEffect(() => {
    void getSeatmap(pnr, sessionId)
      .then((result) => {
        setRows((result.rows as typeof rows) ?? []);
        setColumns((result.columns as Array<string | null>) ?? []);
      })
      .catch((e: { message: string; traceId?: string }) => setError({ message: e.message, traceId: e.traceId }));
  }, [pnr, sessionId]);

  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: "700" }}>Select passengers</Text>
        <View style={{ gap: 6 }}>
          {passengers.map((passenger) => {
            const selected = selectedPassengerIds.includes(passenger.passengerId);
            return (
              <Pressable
                key={passenger.passengerId}
                onPress={() => {
                  if (passenger.checkedIn) {
                    return;
                  }
                  setSelectedPassengerIds((current) => {
                    if (current.includes(passenger.passengerId)) {
                      const remaining = current.filter((value) => value !== passenger.passengerId);
                      if (activePassengerId === passenger.passengerId) {
                        setActivePassengerId(remaining[0] ?? null);
                      }
                      return remaining;
                    }
                    if (!activePassengerId) {
                      setActivePassengerId(passenger.passengerId);
                    }
                    return [...current, passenger.passengerId];
                  });
                }}
                style={{
                  borderWidth: 1,
                  borderRadius: 8,
                  borderColor: selected ? "#0B1F4B" : "#DCD8CF",
                  backgroundColor: passenger.checkedIn ? "#EFECE6" : selected ? "#E8EDF7" : "#fff",
                  padding: 10,
                }}
              >
                <Text style={{ fontWeight: "700" }}>
                  {passenger.passengerId} · {passenger.lastName}/{passenger.firstName}
                </Text>
                <Text>{passenger.checkedIn ? `Already checked in (${passenger.seat ?? "Seat assigned"})` : "Ready for seat selection"}</Text>
              </Pressable>
            );
          })}
        </View>
        {selectedPassengerIds.length ? (
          <Text style={{ marginTop: 8 }}>
            Active passenger:{" "}
            <Text style={{ fontWeight: "700" }}>
              {activePassengerId ?? selectedPassengerIds[0]}
            </Text>
          </Text>
        ) : null}
        {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
        <SeatMap
          rows={rows}
          columns={columns}
          takenSeats={selectedPassengerIds
            .map((passengerId) => seatsByPassengerId[passengerId])
            .filter((seat): seat is string => Boolean(seat))}
          selected={activePassengerId ? seatsByPassengerId[activePassengerId] ?? null : null}
          onSelect={(seat) => {
            if (!activePassengerId) {
              return;
            }
            if (isSeatTakenByAnotherPassenger(seatsByPassengerId, activePassengerId, seat)) {
              Alert.alert("Seat already selected", "Choose a different seat for this passenger.");
              return;
            }
            setSeatsByPassengerId((current) => ({ ...current, [activePassengerId]: seat }));
          }}
        />
        <View style={{ gap: 4 }}>
          {selectedPassengerIds.map((passengerId) => (
            <Pressable
              key={passengerId}
              onPress={() => setActivePassengerId(passengerId)}
              style={{
                borderWidth: 1,
                borderColor: activePassengerId === passengerId ? "#0B1F4B" : "#DCD8CF",
                borderRadius: 6,
                padding: 8,
              }}
            >
              <Text>
                {passengerId}: {seatsByPassengerId[passengerId] ?? "Seat not selected"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Button
          title={loading ? "Submitting..." : "Confirm check-in"}
          onPress={() => {
            if (!selectedPassengerIds.length) {
              Alert.alert("Passenger required", "Select at least one passenger.");
              return;
            }
            const payload = selectedPassengerIds.map((passengerId) => ({
              passengerId,
              seat: seatsByPassengerId[passengerId],
            }));
            if (payload.some((item) => !item.seat)) {
              Alert.alert("Seat required", "Select a seat for every passenger.");
              return;
            }
            if (hasDuplicateSeats(payload as SeatAssignment[])) {
              Alert.alert("Unique seats required", "Each passenger must have a different seat.");
              return;
            }
            setLoading(true);
            void completeCheckin(pnr, {
              sessionId,
              channel: "mobile",
              passengers: payload as Array<{ passengerId: string; seat: string }>,
            })
              .then((result) => navigation.navigate("BoardingPass", result))
              .catch((e: { message: string; traceId?: string }) => setError({ message: e.message, traceId: e.traceId }))
              .finally(() => setLoading(false));
          }}
          disabled={loading || !availablePassengers.length}
        />
        {!availablePassengers.length ? <Text>All passengers are already checked in.</Text> : null}
      </Card>
    </Screen>
  );
}
