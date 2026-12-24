import { apiFetch } from "./client";
import type { Activity, Airport, Booking, FlightOption, Member, Redemption, Tier } from "./types";

export async function getAirports(q?: string) {
  const suffix = q ? `?q=${encodeURIComponent(q)}` : "";
  return apiFetch<{ airports: Airport[] }>(`/airports${suffix}`, { screen: "Home" });
}

export async function searchFlights(query: Record<string, string | number | boolean>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    params.set(k, String(v));
  }
  return apiFetch<{
    query: Record<string, unknown>;
    currency: string;
    dateStrip: Array<{ date: string; lowestPrice: number | null; lowestMiles: number | null; available: boolean }>;
    flights: FlightOption[];
  }>(`/flights/search?${params.toString()}`, { screen: "SearchResults" });
}

export async function getFlightStatus(input: { flightNo?: string; from?: string; to?: string; date?: string }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (v) params.set(k, v);
  }
  return apiFetch<{ date: string; results: Array<Record<string, unknown>> }>(
    `/flights/status?${params.toString()}`,
    { screen: "Home" },
  );
}

export async function createBooking(body: Record<string, unknown>) {
  return apiFetch<Booking>("/bookings", { method: "POST", body, screen: "Payment" });
}

export async function getBooking(pnr: string, lastName: string) {
  return apiFetch<Booking>(`/bookings/${encodeURIComponent(pnr)}?lastName=${encodeURIComponent(lastName)}`, {
    screen: "Trips",
  });
}

export async function getDeals(origin = "SIN", limit = 8) {
  return apiFetch<{ origin: string; currency: string; deals: Array<Record<string, unknown>> }>(
    `/fares/deals?origin=${encodeURIComponent(origin)}&limit=${limit}`,
    { screen: "Home" },
  );
}

export async function login(memberId: string, password: string) {
  return apiFetch<{ token: string; expiresAt: string; member: Member }>("/loyalty/auth/login", {
    method: "POST",
    body: { memberId, password },
    screen: "MilesLogin",
  });
}

export async function getMe() {
  return apiFetch<Member>("/loyalty/me", { auth: true, screen: "MilesDashboard" });
}

export async function getActivity(limit = 20) {
  return apiFetch<{ activity: Activity[] }>(`/loyalty/me/activity?limit=${limit}`, {
    auth: true,
    screen: "MilesDashboard",
  });
}

export async function getTrips() {
  return apiFetch<{ trips: Booking[] }>("/loyalty/me/trips", { auth: true, screen: "Trips" });
}

export async function redeem(body: Record<string, unknown>) {
  return apiFetch<Redemption>("/loyalty/me/redemptions", {
    method: "POST",
    body,
    auth: true,
    screen: "Redeem",
  });
}

export async function getTiers() {
  return apiFetch<{ tiers: Tier[] }>("/loyalty/tiers", { screen: "MilesDashboard" });
}

export async function checkinLookup(body: Record<string, unknown>) {
  return apiFetch<Record<string, unknown>>("/checkin/lookup", {
    method: "POST",
    body,
    screen: "CheckInLookup",
  });
}

export async function getSeatmap(pnr: string, sessionId: string) {
  return apiFetch<Record<string, unknown>>(`/checkin/${encodeURIComponent(pnr)}/seatmap?sessionId=${encodeURIComponent(sessionId)}`, {
    screen: "SeatSelect",
  });
}

export async function completeCheckin(pnr: string, body: Record<string, unknown>) {
  return apiFetch<Record<string, unknown>>(`/checkin/${encodeURIComponent(pnr)}/complete`, {
    method: "POST",
    body,
    screen: "SeatSelect",
  });
}

export async function getBoardingPasses(pnr: string, sessionId: string) {
  return apiFetch<Record<string, unknown>>(
    `/checkin/${encodeURIComponent(pnr)}/boarding-passes?sessionId=${encodeURIComponent(sessionId)}`,
    { screen: "BoardingPass" },
  );
}

export async function chat(body: Record<string, unknown>) {
  return apiFetch<Record<string, unknown>>("/assistant/chat", {
    method: "POST",
    body,
    auth: true,
    timeoutMs: 45000,
    screen: "Assistant",
  });
}
