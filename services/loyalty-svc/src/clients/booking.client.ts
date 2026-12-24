import { Injectable } from "@nestjs/common";
import { config } from "../config";
import { ApiError } from "../common/api-error";

type Booking = Record<string, unknown> & { pnr?: string; milesUsed?: number; payment?: { method?: string } };

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    const message = error instanceof Error ? error.message : "booking-svc request failed";
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new ApiError(504, "UPSTREAM_TIMEOUT", message, { upstream: "booking-svc" });
    }
    throw new ApiError(502, "UPSTREAM_ERROR", message, { upstream: "booking-svc" });
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    const upstreamError = payload.error as
      | { code?: string; message?: string; status?: number }
      | undefined;
    if (response.status === 400) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        upstreamError?.message ?? "booking-svc request failed",
        { ...(upstreamError ?? {}), upstream: "booking-svc" }
      );
    }
    if (response.status === 404) {
      throw new ApiError(
        404,
        "BOOKING_NOT_FOUND",
        upstreamError?.message ?? "booking-svc request failed",
        { ...(upstreamError ?? {}), upstream: "booking-svc" }
      );
    }
    if (response.status === 409) {
      throw new ApiError(
        409,
        upstreamError?.code ?? "FARE_CHANGED",
        upstreamError?.message ?? "Fare changed",
        { ...(upstreamError ?? {}), upstream: "booking-svc" }
      );
    }
    throw new ApiError(
      response.status === 504 ? 504 : 502,
      response.status === 504 ? "UPSTREAM_TIMEOUT" : "UPSTREAM_ERROR",
      upstreamError?.message ?? "booking-svc request failed",
      { ...(upstreamError ?? {}), upstream: "booking-svc" }
    );
  }

  return payload as T;
}

@Injectable()
export class BookingClient {
  public async getTrips(memberId: string): Promise<Booking[]> {
    const timeout = AbortSignal.timeout(3000);
    const response = await fetchJson<{ bookings: Booking[] }>(
      `${config.bookingSvcUrl}/internal/bookings?memberId=${encodeURIComponent(memberId)}`,
      { signal: timeout }
    );
    return response.bookings ?? [];
  }

  public async createBooking(payload: Record<string, unknown>): Promise<Booking> {
    const timeout = AbortSignal.timeout(3000);
    return fetchJson<Booking>(`${config.bookingSvcUrl}/api/bookings`, {
      method: "POST",
      signal: timeout,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload)
    });
  }

  public async patchBookingCabin(pnr: string, cabin: string): Promise<Booking> {
    const timeout = AbortSignal.timeout(3000);
    return fetchJson<Booking>(`${config.bookingSvcUrl}/internal/bookings/${pnr}/cabin`, {
      method: "PATCH",
      signal: timeout,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ cabin })
    });
  }
}
