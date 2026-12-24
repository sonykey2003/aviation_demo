import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { getBooking } from "../api/endpoints";
import type { Booking } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { formatMiles, formatSGD } from "../lib/format";
import { saveRecentBooking } from "../lib/storage";

type RedemptionState = {
  redemption?: { milesDebited: number; milesBalance: number };
};

export function ConfirmationPage() {
  const { pnr = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const state = (location.state as RedemptionState | null) ?? null;
  const lastName = params.get("lastName") ?? "";
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    if (pnr && lastName) {
      saveRecentBooking(pnr, lastName);
    }
  }, [lastName, pnr]);

  useEffect(() => {
    if (!pnr || !lastName) return;
    void getBooking(pnr, lastName)
      .then(setBooking)
      .catch((err) => setError({ message: err.message, traceId: err.traceId }));
  }, [lastName, pnr]);

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 12 }}>
      <h1>Booking confirmed</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      <p>
        Your PNR is <strong>{pnr}</strong>.
      </p>
      {booking ? (
        <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}>
          <strong>Status: {booking.status}</strong>
          <div>
            {booking.segments.map((segment) => (
              <p key={segment.segmentId}>
                {segment.segmentId} · {segment.flightNo} · {segment.origin} → {segment.destination} · {segment.date}
              </p>
            ))}
          </div>
          <p>Passengers: {booking.passengers.map((passenger) => `${passenger.firstName} ${passenger.lastName}`).join(", ")}</p>
          {state?.redemption ? (
            <p>
              Miles debited {formatMiles(state.redemption.milesDebited)} · Balance {formatMiles(state.redemption.milesBalance)}
            </p>
          ) : (
            <p>Total paid: {formatSGD(booking.totalPrice)}</p>
          )}
        </section>
      ) : null}
      <div style={{ display: "flex", gap: 8 }}>
        <Link className="btn btn-secondary" to={`/manage/${pnr}?lastName=${encodeURIComponent(lastName)}`}>
          Manage booking
        </Link>
        <Link className="btn btn-primary" to="/checkin">
          Check in online
        </Link>
      </div>
    </div>
  );
}
