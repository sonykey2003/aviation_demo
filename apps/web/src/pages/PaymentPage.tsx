import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { createBooking, me, redeem } from "../api/endpoints";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { formatMiles, formatSGD } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import { useBookingDraft } from "../state/BookingDraftContext";

function isValidExpiry(value: string): boolean {
  return /^(0[1-9]|1[0-2])\/\d{2}$/.test(value);
}

export function PaymentPage() {
  const draft = useBookingDraft();
  const { member, updateMember } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [cardNumber, setCardNumber] = useState("4242424242424242");
  const [expiry, setExpiry] = useState("12/30");
  const [cvv, setCvv] = useState("123");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const search = draft.search;
  const outbound = draft.outbound;
  const inbound = draft.inbound;
  const passengers = draft.passengers;
  const adultChildCount = (search?.adults ?? 0) + (search?.children ?? 0);
  const passengerTotals = useMemo(() => {
    if (!search || !outbound) {
      return { price: 0, miles: 0 };
    }
    const segments = [outbound, ...(inbound ? [inbound] : [])];
    return segments.reduce(
      (acc, segment) => {
        const infantPrice = Math.round(segment.price * 0.1 * 100) / 100;
        acc.price += segment.price * adultChildCount + infantPrice * search.infants;
        acc.miles += (segment.milesRequired ?? 0) * adultChildCount;
        return acc;
      },
      { price: 0, miles: 0 }
    );
  }, [adultChildCount, inbound, outbound, search]);

  useEffect(() => {
    if (!search?.redeem || member) return;
    const returnTo = encodeURIComponent(location.pathname + location.search);
    navigate(`/straitsmiles/login?returnTo=${returnTo}`, { replace: true });
  }, [location.pathname, location.search, member, navigate, search?.redeem]);

  if (!search || !outbound || passengers.length === 0 || (search.trip === "return" && !inbound)) {
    return (
      <div className="container" style={{ padding: "24px 0" }}>
        <p>No booking in progress. Start with a flight search.</p>
      </div>
    );
  }

  const segments = [
    {
      flightNo: outbound.flightNo,
      date: outbound.date,
      origin: search.from,
      destination: search.to,
      cabin: search.cabin,
      fareFamily: outbound.fareFamily
    },
    ...(inbound
      ? [
          {
            flightNo: inbound.flightNo,
            date: inbound.date,
            origin: search.to,
            destination: search.from,
            cabin: search.cabin,
            fareFamily: inbound.fareFamily
          }
        ]
      : [])
  ];

  const submit = async () => {
    if (!search.redeem) {
      if (!/^\d{16}$/.test(cardNumber)) {
        setError({ message: "Card number must have exactly 16 digits." });
        return;
      }
      if (!isValidExpiry(expiry)) {
        setError({ message: "Expiry must be in MM/YY format." });
        return;
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        setError({ message: "CVV must be 3 or 4 digits." });
        return;
      }
      if (!name.trim()) {
        setError({ message: "Cardholder name is required." });
        return;
      }
    }

    setBusy(true);
    setError(null);
    try {
      if (search.redeem) {
        const redemption = await redeem({
          type: "award-flight",
          expectedMiles: passengerTotals.miles,
          segments,
          passengers: passengers.map((p) => ({
            type: p.type,
            title: p.title,
            firstName: p.firstName,
            lastName: p.lastName,
            dateOfBirth: p.dateOfBirth,
            memberId: p.memberId || null
          })),
          contact: draft.contact,
          channel: "web"
        });
        const profile = await me();
        updateMember(profile);
        draft.clear();
        navigate(`/booking/confirmation/${redemption.pnr}?lastName=${encodeURIComponent(passengers[0]?.lastName ?? "")}`, {
          state: {
            redemption: {
              milesDebited: redemption.milesDebited,
              milesBalance: redemption.milesBalance
            }
          }
        });
      } else {
        const booking = await createBooking({
          segments,
          passengers: passengers.map((p) => ({
            type: p.type,
            title: p.title,
            firstName: p.firstName,
            lastName: p.lastName,
            dateOfBirth: p.dateOfBirth,
            memberId: p.memberId || null
          })),
          contact: draft.contact,
          payment: {
            method: "card",
            cardLast4: cardNumber.slice(-4),
            cardholderName: name
          },
          channel: "web"
        });
        draft.clear();
        navigate(`/booking/confirmation/${booking.pnr}?lastName=${encodeURIComponent(passengers[0]?.lastName ?? "")}`);
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Unable to complete payment",
        traceId: (err as { traceId?: string })?.traceId
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Payment</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {!search.redeem ? (
        <section>
          <p>Demo only — never enter real card details.</p>
          <div style={{ display: "grid", gap: 8, maxWidth: 420 }}>
            <label>
              Card number
              <input value={cardNumber} onChange={(event) => setCardNumber(event.target.value.replace(/\D/g, "").slice(0, 16))} />
            </label>
            <label>
              Expiry MM/YY
              <input value={expiry} onChange={(event) => setExpiry(event.target.value)} />
            </label>
            <label>
              CVV
              <input value={cvv} onChange={(event) => setCvv(event.target.value.replace(/\D/g, "").slice(0, 4))} />
            </label>
            <label>
              Cardholder name
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
          </div>
        </section>
      ) : (
        <section>
          <h2>Confirm redemption</h2>
          <p>
            Miles required: <strong>{formatMiles(passengerTotals.miles)}</strong> + taxes {formatSGD(passengerTotals.price)}
          </p>
        </section>
      )}
      <p>Total: {formatSGD(passengerTotals.price)}</p>
      <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
        {busy ? "Processing…" : search.redeem ? "Confirm redemption" : "Pay and confirm"}
      </button>
    </div>
  );
}
