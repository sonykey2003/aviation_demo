import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { searchFlights } from "../../api/endpoints";
import type { Fare, FlightOption } from "../../api/types";
import { Button } from "../../components/Button";
import { ErrorNotice } from "../../components/ErrorNotice";
import { FareCard } from "../../components/FareCard";
import { Screen } from "../../components/Screen";
import { formatDateLabel, formatLocalTime } from "../../lib/format";
import { theme } from "../../theme";

type Props = NativeStackScreenProps<any>;

export function SearchResultsScreen({ route, navigation }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [outboundFlights, setOutboundFlights] = useState<FlightOption[]>([]);
  const [inboundFlights, setInboundFlights] = useState<FlightOption[]>([]);
  const [selectedOutboundFare, setSelectedOutboundFare] = useState<Fare | null>(null);
  const [selectedInboundFare, setSelectedInboundFare] = useState<Fare | null>(null);
  const [selectedOutboundFlight, setSelectedOutboundFlight] = useState<FlightOption | null>(null);
  const [selectedInboundFlight, setSelectedInboundFlight] = useState<FlightOption | null>(null);
  const [dateStrip, setDateStrip] = useState<Array<{ date: string; available: boolean }>>([]);
  const isReturn = params.trip === "return" && Boolean(params.returnDate);
  const searchKey = JSON.stringify({
    from: params.from,
    to: params.to,
    depart: params.depart,
    returnDate: params.returnDate,
    trip: params.trip,
    cabin: params.cabin,
    adults: params.adults,
    children: params.children,
    infants: params.infants,
    redeem: params.redeem,
  });

  useEffect(() => {
    let active = true;
    const shared = {
      cabin: params.cabin,
      adults: params.adults,
      children: params.children,
      infants: params.infants,
      redeem: params.redeem,
    };
    const outbound = searchFlights({
      from: params.from,
      to: params.to,
      date: params.depart,
      ...shared,
    });
    const inbound = isReturn
      ? searchFlights({
          from: params.to,
          to: params.from,
          date: params.returnDate,
          ...shared,
        })
      : Promise.resolve(null);
    void Promise.all([outbound, inbound])
      .then(([result, inboundResult]) => {
        if (!active) {
          return;
        }
        setError(null);
        setOutboundFlights(result.flights);
        setDateStrip(result.dateStrip.map((item) => ({ date: item.date, available: item.available })));
        setInboundFlights(inboundResult?.flights ?? []);
      })
      .catch((e: { message: string; traceId?: string }) => {
        if (!active) {
          return;
        }
        setError({ message: e.message, traceId: e.traceId });
      });
    return () => {
      active = false;
    };
  }, [isReturn, searchKey]);

  const hasSelection =
    !!selectedOutboundFare &&
    !!selectedOutboundFlight &&
    (!isReturn || (!!selectedInboundFare && !!selectedInboundFlight));
  const hasResults = outboundFlights.length > 0 && (!isReturn || inboundFlights.length > 0);

  return (
    <Screen>
      <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>
        {params.from} → {params.to}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {dateStrip.map((item) => (
          <Text key={item.date} style={{ color: item.available ? theme.colors.primary : theme.colors.textMuted }}>
            {formatDateLabel(item.date)}
          </Text>
        ))}
      </View>
      {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
      {!error ? (
        <LegResults
          title="Outbound"
          flights={outboundFlights}
          selectedFare={selectedOutboundFare}
          selectedFlight={selectedOutboundFlight}
          onSelect={(flight, fare) => {
            setSelectedOutboundFlight(flight);
            setSelectedOutboundFare(fare);
          }}
        />
      ) : null}
      {!error && isReturn ? (
        <LegResults
          title="Return"
          flights={inboundFlights}
          selectedFare={selectedInboundFare}
          selectedFlight={selectedInboundFlight}
          onSelect={(flight, fare) => {
            setSelectedInboundFlight(flight);
            setSelectedInboundFare(fare);
          }}
        />
      ) : null}
      <Button
        title="Continue"
        onPress={() => {
          if (!hasSelection || !hasResults) {
            return;
          }
          const outbound = {
            flight: selectedOutboundFlight,
            fare: selectedOutboundFare,
            date: params.depart,
          };
          const inbound = isReturn
            ? {
                flight: selectedInboundFlight,
                fare: selectedInboundFare,
                date: params.returnDate,
              }
            : null;
          if (!outbound.flight || !outbound.fare || (isReturn && (!inbound || !inbound.flight || !inbound.fare))) {
            return;
          }
          navigation.navigate("Passenger", {
            ...params,
            selectedLegs: [outbound, ...(inbound ? [inbound] : [])],
          });
        }}
        disabled={!hasSelection || !hasResults}
      />
    </Screen>
  );
}

function LegResults({
  title,
  flights,
  selectedFare,
  selectedFlight,
  onSelect,
}: {
  title: string;
  flights: FlightOption[];
  selectedFare: Fare | null;
  selectedFlight: FlightOption | null;
  onSelect: (flight: FlightOption, fare: Fare) => void;
}) {
  if (!flights.length) {
    return <Text>No flights available for {title.toLowerCase()} selection.</Text>;
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{title}</Text>
      {flights.map((flight) => (
        <View key={`${title}-${flight.flightId}`} style={{ gap: 8, paddingVertical: 4 }}>
          <Text style={{ fontWeight: "700" }}>
            {flight.flightNo} · {formatLocalTime(flight.departure)} → {formatLocalTime(flight.arrival)}
          </Text>
          {flight.fares.map((fare) => {
            const active =
              selectedFlight?.flightId === flight.flightId && selectedFare?.fareFamily === fare.fareFamily;
            return (
              <View key={`${flight.flightId}-${fare.fareFamily}`} style={{ gap: 6 }}>
                <FareCard fare={fare} />
                <Button title={active ? "Selected" : "Select fare"} onPress={() => onSelect(flight, fare)} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
