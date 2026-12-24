import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { completeCheckin, seatmap } from "../api/endpoints";
import type { SeatMapResponse } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

function parsePassengerIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function SeatSelectionPage() {
  const { pnr = "" } = useParams();
  const query = useQuery();
  const navigate = useNavigate();
  const sessionId = query.get("sessionId") ?? "";
  const selectedIds = parsePassengerIds(query.get("passengers"));
  const [map, setMap] = useState<SeatMapResponse | null>(null);
  const [seats, setSeats] = useState<Record<string, string>>({});
  const [active, setActive] = useState(selectedIds[0] ?? "");
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  useEffect(() => {
    void seatmap(pnr, sessionId)
      .then(setMap)
      .catch((err) => setError({ message: err.message, traceId: err.traceId }));
  }, [pnr, sessionId]);

  const chooseSeat = (seat: string) => {
    setSeats((prev) => ({ ...prev, [active]: seat }));
    const index = selectedIds.indexOf(active);
    if (index >= 0 && index < selectedIds.length - 1) {
      setActive(selectedIds[index + 1]);
    }
  };

  const selectedSeatValues = Object.values(seats);

  const submit = async () => {
    if (selectedIds.length === 0) {
      setError({ message: "Select at least one passenger to continue." });
      return;
    }
    const payload = selectedIds.map((id) => ({ passengerId: id, seat: seats[id] }));
    if (payload.some((row) => !row.seat)) {
      setError({ message: "Choose a seat for every selected passenger." });
      return;
    }
    if (new Set(payload.map((row) => row.seat)).size !== payload.length) {
      setError({ message: "Each passenger must have a unique seat." });
      return;
    }
    try {
      const response = await completeCheckin(pnr, { sessionId, channel: "web", passengers: payload as Array<{ passengerId: string; seat: string }> });
      navigate(`/checkin/${pnr}/boarding-pass?sessionId=${sessionId}&traceId=${encodeURIComponent(response.traceId)}`);
    } catch (err) {
      setError({ message: (err as Error).message, traceId: (err as { traceId?: string })?.traceId });
    }
  };

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Select seats</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {selectedIds.map((id) => (
          <button
            type="button"
            key={id}
            className={active === id ? "btn btn-primary" : "btn btn-secondary"}
            style={{ height: 36 }}
            onClick={() => setActive(id)}
          >
            {id} {seats[id] ? `· ${seats[id]}` : ""}
          </button>
        ))}
      </div>
      {map ? (
        <div style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12, overflow: "auto" }}>
          {map.rows.map((row) => (
            <div key={row.row} style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
              <strong style={{ width: 30 }}>{row.row}</strong>
              {map.columns.map((column, idx) => {
                if (column === null) return <span key={`${row.row}-aisle-${idx}`} style={{ width: 18 }} />;
                const seat = row.seats.find((s) => s.seat === `${row.row}${column}`);
                if (!seat) return <span key={`${row.row}-${column}`} style={{ width: 34 }} />;
                const selected = selectedSeatValues.includes(seat.seat);
                return (
                  <button
                    type="button"
                    key={seat.seat}
                    disabled={seat.status === "occupied" || (selected && seats[active] !== seat.seat)}
                    className="pill"
                    style={{
                      width: 44,
                      minHeight: 44,
                      borderColor: selected ? "var(--color-accent)" : "var(--color-border)",
                      background: seat.status === "occupied" ? "#eee" : seat.extraLegroom ? "#f8f3dd" : "white"
                    }}
                    onClick={() => chooseSeat(seat.seat)}
                  >
                    {seat.seat}
                  </button>
                );
              })}
            </div>
          ))}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
            <span className="pill">Available</span>
            <span className="pill" style={{ background: "#eee" }}>Occupied</span>
            <span className="pill" style={{ background: "#f8f3dd" }}>Extra legroom</span>
            <span className="pill" style={{ borderColor: "var(--color-accent)" }}>Selected</span>
          </div>
        </div>
      ) : (
        <p>Loading seat map…</p>
      )}
      <button type="button" className="btn btn-primary" onClick={() => void submit()}>
        Confirm check-in
      </button>
    </div>
  );
}
