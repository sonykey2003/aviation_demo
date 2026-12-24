import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { getBooking } from "../api/endpoints";
import type { Booking } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { formatSGD } from "../lib/format";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function ManageBookingPage() {
  const { pnr: pnrParam } = useParams();
  const query = useQuery();
  const [pnr, setPnr] = useState(pnrParam ?? "");
  const [lastName, setLastName] = useState(query.get("lastName") ?? "");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    if (!pnrParam || !query.get("lastName")) return;
    void getBooking(pnrParam, query.get("lastName") as string)
      .then(setBooking)
      .catch((err) => setError({ message: err.message, traceId: err.traceId }));
  }, [pnrParam, query]);

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Manage booking</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          void getBooking(pnr, lastName)
            .then(setBooking)
            .catch((err) => setError({ message: err.message, traceId: err.traceId }));
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input value={pnr} onChange={(event) => setPnr(event.target.value.toUpperCase())} placeholder="PNR" />
        <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" />
        <button type="submit" className="btn btn-primary">
          Find
        </button>
      </form>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {booking ? (
        <article style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}>
          <strong>
            {booking.pnr} · {booking.status}
          </strong>
          <span>
            {booking.segments.map((s) => `${s.flightNo} ${s.origin}→${s.destination}`).join(" · ")}
          </span>
          <span>{booking.passengers.map((p) => `${p.firstName} ${p.lastName}${p.seat ? ` (${p.seat})` : ""}`).join(", ")}</span>
          <span>
            Payment {booking.payment.method === "card" ? `Card ending ${booking.payment.cardLast4}` : "Miles redemption"} · {formatSGD(booking.totalPrice)}
          </span>
          <small>ref {booking.serviceVersion}</small>
          <Link to={`/checkin?pnr=${booking.pnr}&lastName=${encodeURIComponent(booking.passengers[0]?.lastName ?? "")}`} className="btn btn-secondary" style={{ width: "fit-content", display: "inline-flex", alignItems: "center" }}>
            Check in online
          </Link>
        </article>
      ) : null}
    </div>
  );
}
