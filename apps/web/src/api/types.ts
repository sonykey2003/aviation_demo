export type Cabin = "economy" | "premium_economy" | "business" | "first";
export type RevenueFareFamily = "lite" | "value" | "standard" | "flexi";
export type AwardFareFamily = "saver" | "advantage";
export type FareFamily = RevenueFareFamily | AwardFareFamily;
export type PaxType = "adult" | "child" | "infant";
export type Channel = "web" | "mobile" | "kiosk" | "loadgen";
export type TierId = "explorer" | "voyager" | "navigator" | "meridian";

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
  booking: Booking;
}

export interface Tier {
  id: TierId;
  name: string;
  threshold: number;
}

export interface FlightSearchResponse {
  query: {
    from: string;
    to: string;
    date: string;
    cabin: Cabin;
    passengers: { adults: number; children: number; infants: number };
    redeem: boolean;
  };
  currency: "SGD";
  dateStrip: Array<{ date: string; lowestPrice: number | null; lowestMiles: number | null; available: boolean }>;
  flights: FlightOption[];
}

export interface FlightStatusResult {
  flightNo: string;
  origin: string;
  destination: string;
  scheduledDeparture: string;
  scheduledArrival: string;
  estimatedDeparture: string;
  estimatedArrival: string;
  status: "ON_TIME" | "DELAYED" | "BOARDING" | "DEPARTED" | "LANDED" | "CANCELLED";
  delayMinutes: number;
  terminal: string;
  gate: string;
  aircraft: string;
}

export interface DealsResponse {
  origin: string;
  currency: "SGD";
  deals: Array<{
    dealId: string;
    origin: string;
    destination: string;
    destinationCity: string;
    country: string;
    cabin: Cabin;
    fromPrice: number;
    currency: "SGD";
    validUntil: string;
    travelFrom: string;
    travelTo: string;
    theme: string;
  }>;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  member: Member;
}

export interface CheckinLookupResponse {
  sessionId: string;
  pnr: string;
  checkinOpen: boolean;
  segment: {
    segmentId: "S1";
    flightNo: string;
    origin: string;
    destination: string;
    departure: string;
    arrival: string;
    aircraft: string;
    terminal: string;
    gate: string;
    cabin: Cabin;
  };
  passengers: Array<{
    passengerId: string;
    type: PaxType;
    firstName: string;
    lastName: string;
    seat: string | null;
    checkedIn: boolean;
  }>;
}

export interface SeatMapResponse {
  pnr: string;
  flightNo: string;
  cabin: Cabin;
  aircraft: string;
  columns: Array<string | null>;
  rows: Array<{
    row: number;
    seats: Array<{ seat: string; status: "available" | "occupied"; type: "window" | "middle" | "aisle"; extraLegroom: boolean }>;
  }>;
}

export interface CheckinCompleteResponse {
  pnr: string;
  sessionId: string;
  status: "PROCESSING";
  passengers: Array<{ passengerId: string; seat: string; checkedIn: boolean }>;
  pollUrl: string;
  estimatedSeconds: number;
}

export interface BoardingPassesResponse {
  pnr: string;
  status: "NOT_CHECKED_IN" | "PENDING" | "PARTIAL" | "READY";
  boardingPasses: Array<{
    passengerId: string;
    passengerName: string;
    flightNo: string;
    origin: string;
    destination: string;
    departure: string;
    boardingTime: string;
    gate: string;
    terminal: string;
    seat: string;
    cabin: Cabin;
    zone: string;
    sequence: string;
    barcodeData: string;
    issuedAt: string;
    issuedBy: string;
  }>;
}

export interface AssistantChatResponse {
  sessionId: string;
  reply: string;
  toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown>; status: string; durationMs: number }>;
  citations: Array<{ docId: string; title: string }>;
  model: string;
  usage: { inputTokens: number; outputTokens: number; totalTokens: number; costUsd: number };
  llmCalls: number;
  retries: number;
  degraded: boolean;
  traceId: string;
}

export interface ErrorShape {
  error: {
    code: string;
    message: string;
    status: number;
    traceId: string;
    service: string;
    chaos: string | null;
    details: unknown;
  };
}

export interface ParamSpec {
  name: string;
  label: string;
  type: "int" | "float" | "enum" | "enum[]" | "string";
  min?: number;
  max?: number;
  step?: number;
  options?: Array<string | number>;
  pattern?: string;
  unit?: string;
  default: unknown;
  help?: string;
}

export interface ScenarioState {
  id: string;
  group: string;
  title: string;
  description: string;
  targetServices: string[];
  flagKey: string;
  runtimeNote?: string;
  params: ParamSpec[];
  lookFor: string[];
  expectedAlert: string;
  enabled: boolean;
  values: Record<string, unknown>;
  activeSince: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface Preset {
  id: string;
  name: string;
  persona: "P.3" | "P.4" | "P.5" | "P.6";
  description: string;
  scenarios: Array<{ id: string; params: Record<string, unknown> }>;
}

export interface MonkeyConfig {
  enabled: boolean;
  leashed: boolean;
  schedule: {
    startHour: number;
    endHour: number;
    timezone: string;
    weekdaysOnly: boolean;
  };
  meanTimeBetweenKillsMinutes: number;
  minTimeBetweenKillsMinutes: number;
  grouping: "app" | "stack" | "cluster";
  targetNamespaces: string[];
  exceptions: string[];
}

export interface MonkeyRuntime {
  terminationMode: "k8s-delete" | "docker-kill" | "simulated";
  inSchedule: boolean;
  lastKillAt: string | null;
  nextEligibleAt: string | null;
  tickSeconds: number;
}

export interface ChaosState {
  revision: number;
  updatedAt: string;
  mode: "compose" | "k8s";
  awsMode: "local" | "aws";
  environment: string;
  groups: Array<{ id: string; title: string; order: number; scenarioIds: string[] }>;
  scenarios: ScenarioState[];
  presets: Preset[];
  monkey: { config: MonkeyConfig; runtime: MonkeyRuntime };
  observability: {
    traceUrlTemplate: string;
    logsUrlTemplate: string;
    serviceMapUrl: string;
    infraUrl: string;
    rumUrl: string;
    aiUrl: string;
  };
}

export interface StatusReport {
  generatedAt: string;
  mode: "compose" | "k8s";
  services: Array<{
    service: string;
    namespace: string;
    runtime: "java" | "dotnet" | "node" | "python" | "kong" | "nginx" | "litellm";
    platform: "k8s" | "compose" | "vm" | "lambda";
    url: string;
    reachable: boolean;
    httpStatus: number | null;
    latencyMs: number | null;
    status: "ok" | "degraded" | "down";
    version: string | null;
    baselineVersion: string | null;
    activeFaults: string[];
    expectedFaults: string[];
    error: string | null;
  }>;
  lambda: {
    functionName: string;
    mode: "aws" | "local";
    reservedConcurrency: number | null;
    lastModified: string | null;
    state: string | null;
    error: string | null;
  };
}

export interface ErrorEvent {
  id: string;
  time: string;
  method: string;
  path: string;
  route: string | null;
  status: number;
  traceId: string | null;
  service: string;
  latencyMs: number | null;
  chaosScenario: string | null;
  source: "gateway";
}

export interface TerminationRecord {
  id: string;
  time: string;
  trigger: "schedule" | "manual";
  grouping: "app" | "stack" | "cluster";
  namespace: string;
  service: string;
  pod: string;
  mode: "k8s-delete" | "docker-kill" | "simulated" | "dry-run";
  result: "terminated" | "would-terminate" | "simulated" | "failed" | "skipped";
  reason: string;
  traceId: string | null;
}

export interface MonkeyCandidatePod {
  name: string;
  phase: string;
  startedAt: string | null;
  restarts: number;
}

export interface MonkeyCandidateTarget {
  namespace: string;
  service: string;
  pods: MonkeyCandidatePod[];
}

export interface MonkeyCandidatesResponse {
  mode: "k8s" | "docker" | "simulated";
  targets: MonkeyCandidateTarget[];
}
