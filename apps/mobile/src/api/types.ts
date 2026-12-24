export type Cabin = "economy" | "premium_economy" | "business" | "first";
export type RevenueFareFamily = "lite" | "value" | "standard" | "flexi";
export type AwardFareFamily = "saver" | "advantage";
export type FareFamily = RevenueFareFamily | AwardFareFamily;
export type PaxType = "adult" | "child" | "infant";
export type Channel = "web" | "mobile" | "kiosk" | "loadgen";
export type TierId = "explorer" | "voyager" | "navigator" | "meridian";
export type MonkeyGrouping = "service" | "runtime" | "namespace";
export type MonkeyMode = "leashed" | "unleashed";
export type MonkeyResult = "terminated" | "dry-run" | "no-eligible-target";

export interface Airport {
  code: string;
  name: string;
  city: string;
  country: string;
  region: string;
  utcOffset: string;
  isHub: boolean;
}

export interface Fare {
  fareFamily: FareFamily;
  fareName: string;
  cabin: Cabin;
  price: number;
  currency: "SGD";
  milesRequired: number | null;
  seatsLeft: number;
  refundable: boolean;
  changeFee: number | null;
  baggageKg: number;
  milesEarned: number;
}

export interface FlightOption {
  flightId: string;
  flightNo: string;
  origin: string;
  destination: string;
  departure: string;
  arrival: string;
  durationMinutes: number;
  stops: 0;
  aircraft: string;
  terminal: string;
  fares: Fare[];
}

export interface Segment {
  segmentId: "S1" | "S2";
  flightNo: string;
  date: string;
  origin: string;
  destination: string;
  originCity: string;
  destinationCity: string;
  departure: string;
  arrival: string;
  durationMinutes: number;
  aircraft: string;
  terminal: string;
  cabin: Cabin;
  fareFamily: FareFamily;
  fareName: string;
}

export interface Passenger {
  passengerId: string;
  type: PaxType;
  title: "MR" | "MS" | "MRS" | "MSTR" | "MISS" | "DR";
  firstName: string;
  lastName: string;
  memberId: string | null;
  seat: string | null;
  checkedIn: boolean;
}

export interface Booking {
  pnr: string;
  status: "CONFIRMED" | "CANCELLED";
  segments: Segment[];
  passengers: Passenger[];
  contact: { email: string; phone: string };
  payment: { method: "card"; cardLast4: string } | { method: "miles"; memberId: string; milesAmount: number };
  totalPrice: number;
  currency: "SGD";
  milesUsed: number;
  milesEarned: number;
  channel: Channel;
  serviceVersion: string;
  createdAt: string;
}

export interface Member {
  memberId: string;
  title: string;
  firstName: string;
  lastName: string;
  email: string;
  tier: TierId;
  tierName: string;
  milesBalance: number;
  tierMiles: number;
  nextTier: TierId | null;
  tierMilesToNext: number | null;
  memberSince: string;
}

export interface Activity {
  activityId: string;
  date: string;
  type: "ACCRUAL" | "REDEMPTION" | "ADJUSTMENT" | "EXPIRY";
  description: string;
  miles: number;
  pnr: string | null;
}

export interface Redemption {
  redemptionId: string;
  type: "award-flight" | "upgrade";
  status: "CONFIRMED";
  milesDebited: number;
  milesBalance: number;
  pnr: string;
  booking?: Booking;
}

export interface Tier {
  id: TierId;
  name: string;
  threshold: number;
}

export interface TerminationRecord {
  id: string;
  at: string;
  grouping: MonkeyGrouping;
  targetService: string | null;
  targetNamespace: string | null;
  targetRuntime: string | null;
  podName: string | null;
  dryRun: boolean;
  result: MonkeyResult;
  reason: string;
  traceId: string | null;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    status: number;
    traceId: string;
    service: string;
    chaos: string | null;
    details: Record<string, unknown> | null;
  };
}
