import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { checkinLookup } from "../api/endpoints";
import type { CheckinLookupResponse } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";

function useInitialQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function CheckInPage() {
  const query = useInitialQuery();
  const navigate = useNavigate();
  const [pnr, setPnr] = useState(query.get("pnr") ?? "");
  const [lastName, setLastName] = useState(query.get("lastName") ?? "");
  const [lookup, setLookup] = useState<CheckinLookupResponse | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const runLookup = async () => {
    try {
      const response = await checkinLookup({ pnr: pnr.toUpperCase(), lastName, channel: "web" });
      setLookup(response);
      setError(null);
      setSelected(Object.fromEntries(response.passengers.map((p) => [p.passengerId, !p.checkedIn])));
    } catch (err) {
      setError({ message: (err as Error).message, traceId: (err as { traceId?: string })?.traceId });
      setLookup(null);
    }
  };

  useEffect(() => {
    if (!query.get("pnr") || !query.get("lastName")) return;
    void runLookup();
  }, [query]);

  const selectedIds = lookup
    ? lookup.passengers
        .filter((p) => selected[p.passengerId] && !p.checkedIn)
        .map((p) => p.passengerId)
    : [];

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Online check-in</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void runLookup();
        }}
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
      >
        <input value={pnr} onChange={(event) => setPnr(event.target.value)} placeholder="PNR" required />
        <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" required />
        <button type="submit" className="btn btn-primary">
          Find booking
        </button>
      </form>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {lookup ? (
        <section style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}>
          <strong>
            {lookup.pnr} · {lookup.segment.flightNo} {lookup.segment.origin}→{lookup.segment.destination}
          </strong>
          {!lookup.checkinOpen ? (
            <p>Check-in is currently closed for this booking.</p>
          ) : (
            <>
              {lookup.passengers.map((p) => (
                <label key={p.passengerId} style={{ display: "flex", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selected[p.passengerId])}
                    disabled={p.checkedIn}
                    onChange={(event) =>
                      setSelected((prev) => ({ ...prev, [p.passengerId]: event.target.checked }))
                    }
                  />
                  {p.firstName} {p.lastName} {p.checkedIn ? "(already checked in)" : ""}
                </label>
              ))}
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  navigate(
                    `/checkin/${lookup.pnr}/seats?sessionId=${lookup.sessionId}&passengers=${encodeURIComponent(
                      JSON.stringify(selectedIds)
                    )}`
                  )
                }
              >
                Continue to seats
              </button>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
