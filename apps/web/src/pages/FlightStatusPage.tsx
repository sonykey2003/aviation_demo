import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { getFlightStatus } from "../api/endpoints";
import type { FlightStatusResult } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { addIsoDateDays, formatIsoOffsetTime, todayInSingapore } from "../lib/format";
import styles from "./FlightStatusPage.module.css";

function useInitialQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

function badgeClass(status: FlightStatusResult["status"]): string {
  if (status === "ON_TIME") return styles.badgeOnTime;
  if (status === "DELAYED") return styles.badgeDelayed;
  if (status === "BOARDING") return styles.badgeBoarding;
  if (status === "DEPARTED") return styles.badgeDeparted;
  if (status === "LANDED") return styles.badgeLanded;
  return styles.badgeCancelled;
}

export function FlightStatusPage() {
  const query = useInitialQuery();
  const [flightNo, setFlightNo] = useState(query.get("flightNo") ?? "SX318");
  const [from, setFrom] = useState(query.get("from") ?? "SIN");
  const [to, setTo] = useState(query.get("to") ?? "LHR");
  const [date, setDate] = useState(query.get("date") ?? todayInSingapore());
  const [mode, setMode] = useState<"flight" | "route">(query.get("from") && query.get("to") ? "route" : "flight");
  const [results, setResults] = useState<FlightStatusResult[]>([]);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const run = async () => {
    try {
      const params =
        mode === "flight"
          ? `flightNo=${encodeURIComponent(flightNo.toUpperCase())}&date=${date}`
          : `from=${encodeURIComponent(from.toUpperCase())}&to=${encodeURIComponent(to.toUpperCase())}&date=${date}`;
      const response = await getFlightStatus(params);
      setResults(response.results);
      setError(null);
    } catch (err) {
      setError({ message: (err as Error).message, traceId: (err as { traceId?: string })?.traceId });
      setResults([]);
    }
  };

  useEffect(() => {
    if (query.get("flightNo") || (query.get("from") && query.get("to"))) {
      void run();
    }
  }, [query]);

  const dateChips = [
    { label: "Yesterday", value: addIsoDateDays(todayInSingapore(), -1) },
    { label: "Today", value: todayInSingapore() },
    { label: "Tomorrow", value: addIsoDateDays(todayInSingapore(), 1) }
  ];

  return (
    <div className={`container ${styles.page}`}>
      <h1>Flight status</h1>
      <div className={styles.modeButtons}>
        <button type="button" className={mode === "flight" ? "btn btn-primary" : "btn btn-secondary"} onClick={() => setMode("flight")}>
          By flight number
        </button>
        <button type="button" className={mode === "route" ? "btn btn-primary" : "btn btn-secondary"} onClick={() => setMode("route")}>
          By route
        </button>
      </div>
      <div className={styles.dateChips}>
        {dateChips.map((chip) => (
          <button key={chip.label} type="button" className={chip.value === date ? styles.dateActive : styles.dateChip} onClick={() => setDate(chip.value)}>
            {chip.label}
          </button>
        ))}
      </div>
      <div className={styles.searchRow}>
        {mode === "flight" ? (
          <input value={flightNo} onChange={(event) => setFlightNo(event.target.value.toUpperCase())} placeholder="Flight number" />
        ) : (
          <>
            <input value={from} onChange={(event) => setFrom(event.target.value.toUpperCase())} placeholder="From" />
            <input value={to} onChange={(event) => setTo(event.target.value.toUpperCase())} placeholder="To" />
          </>
        )}
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        <button type="button" className="btn btn-primary" onClick={() => void run()}>
          Search
        </button>
      </div>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      <div className={styles.resultGrid}>
        {results.map((result) => (
          <article key={`${result.flightNo}-${result.scheduledDeparture}`} className={styles.resultCard}>
            <div className={styles.resultHeader}>
              <strong>{result.flightNo}</strong>
              <span className={badgeClass(result.status)}>{result.status.replace("_", " ")}</span>
            </div>
            <p>
              {result.origin} → {result.destination}
            </p>
            <p>
              Scheduled {formatIsoOffsetTime(result.scheduledDeparture)} · Estimated {formatIsoOffsetTime(result.estimatedDeparture)}
            </p>
            <p>
              Gate {result.gate} · Terminal {result.terminal} · {result.aircraft}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
