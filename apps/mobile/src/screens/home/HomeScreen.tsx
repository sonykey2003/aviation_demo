import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { getAirports, getDeals } from "../../api/endpoints";
import { brand } from "../../brand";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Logo } from "../../components/Logo";
import { Screen } from "../../components/Screen";
import { formatDateLabel, formatSGD } from "../../lib/format";
import { theme } from "../../theme";

type Props = NativeStackScreenProps<any>;

const cabins = ["economy", "premium_economy", "business", "first"] as const;
const tripOptions = [
  { key: "oneway", label: "One-way" },
  { key: "return", label: "Return" },
] as const;

export function clampReturnDate(departDate: string, returnDate: string) {
  return returnDate < departDate ? departDate : returnDate;
}

export function HomeScreen({ navigation }: Props) {
  const todaySg = useMemo(
    () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(new Date()),
    [],
  );
  const [trip, setTrip] = useState<"oneway" | "return">("oneway");
  const [redeem, setRedeem] = useState(false);
  const [from, setFrom] = useState("SIN");
  const [to, setTo] = useState("LHR");
  const [depart, setDepart] = useState(todaySg);
  const [ret, setRet] = useState(shiftDate(todaySg, 7));
  const [cabin, setCabin] = useState<(typeof cabins)[number]>("economy");
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [deals, setDeals] = useState<Array<DealCard>>([]);
  const [airports, setAirports] = useState<Array<{ code: string; city: string; name: string }>>([]);
  const [pickerTarget, setPickerTarget] = useState<"from" | "to" | null>(null);
  const [promoIndex, setPromoIndex] = useState(0);

  const loadAirports = React.useCallback(() => {
    return getAirports()
      .then((result) => {
        setAirports(
          result.airports.map((airport) => ({
            code: airport.code,
            city: airport.city,
            name: airport.name,
          })),
        );
      })
      .catch(() => undefined);
  }, []);

  const openAirportPicker = React.useCallback(
    (target: "from" | "to") => {
      if (!airports.length) {
        void loadAirports();
      }
      setPickerTarget(target);
    },
    [airports.length, loadAirports],
  );

  useEffect(() => {
    let active = true;
    void getDeals("SIN", 8)
      .then((result) => {
        if (active) {
          setDeals(result.deals as DealCard[]);
        }
      })
      .catch(() => undefined);
    void loadAirports();
    const timer = setInterval(() => {
      setPromoIndex((current) => (current + 1) % brand.promos.length);
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const promo = useMemo(() => brand.promos[promoIndex] ?? brand.promos[0], [promoIndex]);
  const totalPax = adults + children + infants;
  const isSearchDisabled = !from || !to || from === to || infants > adults || totalPax > 9;
  const selectedAirportLabel = pickerTarget === "from" ? from : to;

  return (
    <Screen>
      <View style={{ backgroundColor: brand.colors.primary, padding: theme.spacing.lg, borderRadius: theme.radius.lg, gap: 8 }}>
        <Logo />
        <Text style={{ color: "#fff", fontSize: theme.typography.size.lg }}>{promo}</Text>
      </View>

      <Card>
        <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>Book trip</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {tripOptions.map((option) => (
            <Pill
              key={option.key}
              active={trip === option.key}
              label={option.label}
              onPress={() => setTrip(option.key)}
            />
          ))}
          <Pill active={redeem} label="Redeem" onPress={() => setRedeem((v) => !v)} accent />
        </View>
        <Pressable style={inputBox} onPress={() => openAirportPicker("from")}>
          <Text style={{ color: theme.colors.textMuted }}>From</Text>
          <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{from.toUpperCase()}</Text>
        </Pressable>
        <Pressable style={inputBox} onPress={() => openAirportPicker("to")}>
          <Text style={{ color: theme.colors.textMuted }}>To</Text>
          <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{to.toUpperCase()}</Text>
        </Pressable>
        <DateStepper
          label="Depart"
          value={depart}
          minDate={todaySg}
          onChange={(nextDepart) => {
            setDepart(nextDepart);
            setRet((current) => clampReturnDate(nextDepart, current));
          }}
        />
        {trip === "return" ? (
          <DateStepper label="Return" value={ret} onChange={setRet} minDate={depart} />
        ) : null}
        <Text style={{ color: theme.colors.textMuted }}>Cabin</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {cabins.map((id) => (
            <Pill
              key={id}
              active={cabin === id}
              label={id.replace("_", " ")}
              onPress={() => setCabin(id)}
            />
          ))}
        </View>
        <CounterRow
          label="Adults"
          value={adults}
          min={1}
          max={Math.min(9, 9 - children - infants)}
          onChange={(value) => {
            setAdults(value);
            setInfants((current) => Math.min(current, value));
          }}
        />
        <CounterRow
          label="Children"
          value={children}
          min={0}
          max={Math.min(8, 9 - adults - infants)}
          onChange={setChildren}
        />
        <CounterRow
          label="Infants"
          value={infants}
          min={0}
          max={Math.min(adults, 9 - adults - children)}
          onChange={setInfants}
        />
        {infants > adults || totalPax > 9 ? (
          <Text style={{ color: theme.colors.danger }}>Infants cannot exceed adults; total passengers must be 9 or fewer.</Text>
        ) : null}
        <Button
          title="Search flights"
          onPress={() => {
            if (isSearchDisabled) {
              return;
            }
            navigation.navigate("SearchResults", {
              from: from.toUpperCase(),
              to: to.toUpperCase(),
              depart,
              returnDate: trip === "return" ? ret : "",
              trip,
              cabin,
              adults,
              children,
              infants,
              redeem,
            });
          }}
          disabled={isSearchDisabled}
        />
      </Card>

      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontWeight: "700", color: theme.colors.primary }}>Deals from Singapore</Text>
          <Pressable onPress={() => navigation.navigate("Settings")}><Text style={{ color: theme.colors.primary }}>⚙</Text></Pressable>
        </View>
        {deals.slice(0, 5).map((deal, index) => (
          <Pressable
            key={`${deal.dealId ?? index}`}
            onPress={() =>
              navigation.navigate("SearchResults", {
                from: "SIN",
                to: String(deal.destination ?? "LHR").toUpperCase(),
                depart,
                returnDate: "",
                trip: "oneway",
                cabin: "economy",
                adults: 1,
                children: 0,
                infants: 0,
                redeem: false,
              })
            }
            style={{ paddingVertical: 6 }}
          >
            <Text>
              {String(deal.destinationCity ?? deal.destination)} · {formatSGD(Number(deal.fromPrice ?? 0))} · {formatDateLabel(String(deal.validUntil ?? ""))}
            </Text>
          </Pressable>
        ))}
      </Card>
      <Modal visible={pickerTarget !== null} transparent animationType="slide" onRequestClose={() => setPickerTarget(null)}>
        <View style={{ flex: 1, backgroundColor: "#00000055", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: "65%" }}>
            <Text style={{ color: theme.colors.primary, fontWeight: "700", marginBottom: 8 }}>
              Select airport ({selectedAirportLabel.toUpperCase()})
            </Text>
            <FlatList
              data={airports}
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    if (pickerTarget === "from") {
                      setFrom(item.code.toUpperCase());
                    } else {
                      setTo(item.code.toUpperCase());
                    }
                    setPickerTarget(null);
                  }}
                  style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}
                >
                  <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{item.code.toUpperCase()}</Text>
                  <Text style={{ color: theme.colors.textMuted }}>{item.city} · {item.name}</Text>
                </Pressable>
              )}
            />
            <Button title="Close" onPress={() => setPickerTarget(null)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function DateStepper({
  label,
  value,
  onChange,
  minDate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
}) {
  const canDecrement = !minDate || value > minDate;
  return (
    <View style={inputBox}>
      <Text style={{ color: theme.colors.textMuted }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => canDecrement && onChange(shiftDate(value, -1))} disabled={!canDecrement}>
          <Text style={{ color: canDecrement ? theme.colors.primary : theme.colors.textMuted, fontSize: 18 }}>-</Text>
        </Pressable>
        <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{formatDateLabel(value)}</Text>
        <Pressable onPress={() => onChange(shiftDate(value, 1))}>
          <Text style={{ color: theme.colors.primary, fontSize: 18 }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function CounterRow({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <View style={inputBox}>
      <Text style={{ color: theme.colors.textMuted }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
          <Text style={{ color: value > min ? theme.colors.primary : theme.colors.textMuted, fontSize: 18 }}>-</Text>
        </Pressable>
        <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{value}</Text>
        <Pressable onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
          <Text style={{ color: value < max ? theme.colors.primary : theme.colors.textMuted, fontSize: 18 }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Pill({
  active,
  label,
  onPress,
  accent,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  accent?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: active ? (accent ? brand.colors.accent : theme.colors.primary) : theme.colors.border,
        backgroundColor: active ? (accent ? "#FFF7E0" : theme.colors.primarySoft) : "#fff",
      }}
    >
      <Text style={{ color: active ? theme.colors.primary : theme.colors.textMuted, textTransform: "capitalize" }}>{label}</Text>
    </Pressable>
  );
}

interface DealCard {
  dealId?: string;
  destination?: string;
  destinationCity?: string;
  fromPrice?: number;
  validUntil?: string;
}

const inputBox = {
  borderWidth: 1,
  borderColor: theme.colors.border,
  borderRadius: 6,
  paddingHorizontal: 10,
  paddingVertical: 8,
  gap: 4,
} as const;
