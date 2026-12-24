import React, { useState } from "react";
import { Text, TextInput } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { createBooking, redeem } from "../../api/endpoints";
import { ApiError } from "../../api/client";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";
import { useTrips } from "../../state/TripsContext";

type Props = NativeStackScreenProps<any>;

export function PaymentScreen({ route, navigation }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const [cardLast4, setCardLast4] = useState("4242");
  const [cardholderName, setCardholderName] = useState("Mei Ling Tan");
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { addTrip } = useTrips();

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const selectedLegs = (params.selectedLegs as Array<Record<string, any>>) ?? [];
      const passengers = (params.passengers as Array<Record<string, unknown>>) ?? [];
      const contact = params.contact as { email: string; phone: string };
      const segments = selectedLegs.map((leg) => ({
        flightNo: String(leg.flight?.flightNo ?? ""),
        date: String(leg.date ?? ""),
        origin: String(leg.flight?.origin ?? ""),
        destination: String(leg.flight?.destination ?? ""),
        cabin: String(leg.fare?.cabin ?? "economy"),
        fareFamily: String(leg.fare?.fareFamily ?? "value"),
      }));
      if (!segments.length || !passengers.length) {
        throw new Error("Missing booking details");
      }
      if (params.redeem) {
        const eligiblePassengerCount = passengers.filter((passenger) => passenger.type !== "infant").length;
        const expectedMiles = selectedLegs.reduce(
          (sum, leg) => sum + Number(leg.fare?.milesRequired ?? 0) * eligiblePassengerCount,
          0,
        );
        const redemption = await redeem({
          type: "award-flight",
          segments,
          expectedMiles,
          passengers,
          contact,
          channel: "mobile",
        });
        const booking = redemption.booking as { pnr: string } | undefined;
        if (booking?.pnr) {
          await addTrip({ pnr: booking.pnr, lastName: String(passengers[0]?.lastName ?? "") });
        }
        navigation.navigate("Confirmation", {
          pnr: booking?.pnr ?? "PENDING",
          lastName: String(passengers[0]?.lastName ?? ""),
          payload: redemption,
        });
      } else {
        const booking = await createBooking({
          segments,
          passengers,
          contact,
          payment: { method: "card", cardLast4, cardholderName },
          channel: "mobile",
        });
        await addTrip({ pnr: booking.pnr, lastName: String(passengers[0]?.lastName ?? "") });
        navigation.navigate("Confirmation", {
          pnr: booking.pnr,
          lastName: String(passengers[0]?.lastName ?? ""),
          payload: booking,
        });
      }
    } catch (e) {
      const apiError = e as ApiError;
      setError({ message: apiError.message, traceId: apiError.traceId });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Text>Demo only — never enter real card details.</Text>
        {!params.redeem ? (
          <>
            <TextInput value={cardLast4} onChangeText={setCardLast4} placeholder="Card last 4" keyboardType="number-pad" />
            <TextInput value={cardholderName} onChangeText={setCardholderName} placeholder="Cardholder name" />
          </>
        ) : (
          <Text>Redeem miles for this booking.</Text>
        )}
        {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
        <Button title={submitting ? "Processing..." : "Confirm"} onPress={() => void submit()} disabled={submitting} />
      </Card>
    </Screen>
  );
}
