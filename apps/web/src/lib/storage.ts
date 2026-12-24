import type { Booking, Member } from "../api/types";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const keys = {
  token: "straits.token",
  member: "straits.member",
  bookingDraft: "straits.bookingDraft",
  chaosPin: "straits.chaosPin",
  recentBookings: "straits.recentBookings"
} as const;

function readJson<T>(key: string): T | null {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: JsonValue): void {
  sessionStorage.setItem(key, JSON.stringify(value));
}

export function getToken(): string | null {
  return sessionStorage.getItem(keys.token);
}

export function setToken(token: string | null): void {
  if (token) sessionStorage.setItem(keys.token, token);
  else sessionStorage.removeItem(keys.token);
}

export function getMember(): Member | null {
  return readJson<Member>(keys.member);
}

export function setMember(member: Member | null): void {
  if (member) writeJson(keys.member, member as unknown as JsonValue);
  else sessionStorage.removeItem(keys.member);
}

export function getBookingDraft<T>(): T | null {
  return readJson<T>(keys.bookingDraft);
}

export function setBookingDraft<T extends JsonValue>(draft: T | null): void {
  if (draft) writeJson(keys.bookingDraft, draft);
  else sessionStorage.removeItem(keys.bookingDraft);
}

export function getChaosPin(): string | null {
  return sessionStorage.getItem(keys.chaosPin);
}

export function setChaosPin(pin: string | null): void {
  if (pin) sessionStorage.setItem(keys.chaosPin, pin);
  else sessionStorage.removeItem(keys.chaosPin);
}

export function saveRecentBooking(pnr: string, lastName: string): void {
  const current = (localStorage.getItem(keys.recentBookings)
    ? JSON.parse(localStorage.getItem(keys.recentBookings) as string)
    : []) as Array<{ pnr: string; lastName: string }>;
  const next = [{ pnr, lastName }, ...current.filter((item) => item.pnr !== pnr)].slice(0, 5);
  localStorage.setItem(keys.recentBookings, JSON.stringify(next));
}

export function clearAuthStorage(): void {
  setToken(null);
  setMember(null);
}

export type RecentBooking = Booking;
