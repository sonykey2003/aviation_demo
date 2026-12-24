import { apiFetch, apiFetchWithMeta } from "./client";
import type {
  Activity,
  Airport,
  AssistantChatResponse,
  BoardingPassesResponse,
  Booking,
  CheckinCompleteResponse,
  CheckinLookupResponse,
  DealsResponse,
  FlightSearchResponse,
  FlightStatusResult,
  LoginResponse,
  Member,
  Redemption,
  SeatMapResponse,
  Tier
} from "./types";

export function getAirports(q?: string): Promise<{ airports: Airport[] }> {
  const search = q ? `?q=${encodeURIComponent(q)}` : "";
  return apiFetch(`/airports${search}`);
}

export function searchFlights(query: string): Promise<FlightSearchResponse> {
  return apiFetch(`/flights/search?${query}`, { route: "/booking/search" });
}

export function getFlightStatus(params: string): Promise<{ date: string; results: FlightStatusResult[] }> {
  return apiFetch(`/flights/status?${params}`, { route: "/flight-status" });
}

export function createBooking(body: unknown): Promise<Booking> {
  return apiFetch("/bookings", { method: "POST", body, route: "/booking/payment" });
}

export function getBooking(pnr: string, lastName: string): Promise<Booking> {
  return apiFetch(`/bookings/${pnr}?lastName=${encodeURIComponent(lastName)}`, {
    route: "/manage"
  });
}

export function getDeals(origin = "SIN", limit = 8): Promise<DealsResponse> {
  return apiFetch(`/fares/deals?origin=${encodeURIComponent(origin)}&limit=${limit}`);
}

export function login(memberId: string, password: string): Promise<LoginResponse> {
  return apiFetch("/loyalty/auth/login", {
    method: "POST",
    body: { memberId, password },
    route: "/straitsmiles/login"
  });
}

export function me(): Promise<Member> {
  return apiFetch("/loyalty/me", { auth: true, route: "/straitsmiles/dashboard" });
}

export function activity(limit = 20): Promise<{ activity: Activity[] }> {
  return apiFetch(`/loyalty/me/activity?limit=${limit}`, { auth: true });
}

export function trips(): Promise<{ trips: Booking[] }> {
  return apiFetch("/loyalty/me/trips", { auth: true });
}

export function redeem(body: unknown): Promise<Redemption> {
  return apiFetch("/loyalty/me/redemptions", { method: "POST", body, auth: true });
}

export function tiers(): Promise<{ tiers: Tier[] }> {
  return apiFetch("/loyalty/tiers");
}

export function checkinLookup(body: {
  pnr: string;
  lastName: string;
  channel: "web";
}): Promise<CheckinLookupResponse> {
  return apiFetch("/checkin/lookup", { method: "POST", body, route: "/checkin" });
}

export function seatmap(pnr: string, sessionId: string): Promise<SeatMapResponse> {
  return apiFetch(`/checkin/${pnr}/seatmap?sessionId=${encodeURIComponent(sessionId)}`);
}

export function completeCheckin(
  pnr: string,
  body: {
    sessionId: string;
    channel: "web";
    passengers: Array<{ passengerId: string; seat: string }>;
  }
): Promise<CheckinCompleteResponse & { traceId: string }> {
  return apiFetchWithMeta<CheckinCompleteResponse>(`/checkin/${pnr}/complete`, {
    method: "POST",
    body,
    route: "/checkin"
  }).then(({ data, traceId }) => ({ ...data, traceId }));
}

export function boardingPasses(pnr: string, sessionId: string): Promise<BoardingPassesResponse> {
  return apiFetch(`/checkin/${pnr}/boarding-passes?sessionId=${encodeURIComponent(sessionId)}`);
}

export function chat(body: {
  sessionId: string;
  message: string;
  memberId?: string;
  channel: "web";
  locale: "en-SG";
}): Promise<AssistantChatResponse> {
  return apiFetch("/assistant/chat", {
    method: "POST",
    body,
    auth: true,
    route: "/assistant",
    timeoutMs: 45000
  });
}
