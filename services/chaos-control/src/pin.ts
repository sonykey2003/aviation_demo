import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./http";
import { config } from "./config";

type AttemptRecord = Map<string, number[]>;

const attempts: AttemptRecord = new Map();
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const existing = attempts.get(ip) ?? [];
  const recent = existing.filter((timestamp) => now - timestamp < WINDOW_MS);
  attempts.set(ip, recent);
  return recent.length >= MAX_ATTEMPTS;
}

function registerFailure(ip: string): void {
  const now = Date.now();
  const existing = attempts.get(ip) ?? [];
  existing.push(now);
  attempts.set(ip, existing.filter((timestamp) => now - timestamp < WINDOW_MS));
}

function clearFailures(ip: string): void {
  attempts.delete(ip);
}

export function verifyPin(pin: string | undefined, ip: string): void {
  if (!config.chaosPin) {
    throw new ApiError(503, "CHAOS_PIN_NOT_CONFIGURED", "Chaos PIN is not configured");
  }
  if (isRateLimited(ip)) {
    throw new ApiError(429, "RATE_LIMITED", "Too many PIN failures");
  }
  if (!pin) {
    registerFailure(ip);
    throw new ApiError(403, "CHAOS_PIN_INVALID", "Chaos PIN is invalid");
  }

  const expected = Buffer.from(config.chaosPin);
  const actual = Buffer.from(pin);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    registerFailure(ip);
    throw new ApiError(403, "CHAOS_PIN_INVALID", "Chaos PIN is invalid");
  }

  clearFailures(ip);
}
