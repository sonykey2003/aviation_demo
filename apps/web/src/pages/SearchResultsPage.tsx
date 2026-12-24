import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { searchFlights } from "../api/endpoints";
import type { Fare, FlightOption, FlightSearchResponse } from "../api/types";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { formatDateChip, formatDuration, formatIsoOffsetTime, formatMiles, formatSGD } from "../lib/format";
import { useBookingDraft, type SearchDraft } from "../state/BookingDraftContext";
import styles from "./SearchResultsPage.module.css";

type Leg = "outbound" | "inbound";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

function parseSearchDraft(query: URLSearchParams): SearchDraft {
  const adults = Number.parseInt(query.get("adults") ?? "1", 10);
  const children = Number.parseInt(query.get("children") ?? "0", 10);
  const infants = Number.parseInt(query.get("infants") ?? "0", 10);
  return {
    trip: (query.get("trip") as "oneway" | "return") || "oneway",
    from: (query.get("from") ?? "SIN").toUpperCase(),
    to: (query.get("to") ?? "").toUpperCase(),
    depart: query.get("depart") ?? "",
    returnDate: query.get("return") ?? "",
    cabin: (query.get("cabin") as SearchDraft["cabin"]) || "economy",
    adults: Number.isFinite(adults) ? adults : 1,
    children: Number.isFinite(children) ? children : 0,
    infants: Number.isFinite(infants) ? infants : 0,
    redeem: query.get("redeem") === "true"
  };
}

function makeSearchQuery(search: SearchDraft, leg: Leg, date: string): URLSearchParams {
  const from = leg === "outbound" ? search.from : search.to;
  const to = leg === "outbound" ? search.to : search.from;
  return new URLSearchParams({
    from,
    to,
    date,
    cabin: search.cabin,
    adults: String(search.adults),
    children: String(search.children),
    infants: String(search.infants),
    redeem: String(search.redeem)
  });
}

function fareTotal(fare: { price: number }, search: SearchDraft): number {
  const adultChild = search.adults + search.children;
  const infantFare = Math.round(fare.price * 0.1 * 100) / 100;
  return fare.price * adultChild + infantFare * search.infants;
}

function milesTotal(milesRequired: number | null, search: SearchDraft): number {
  if (!milesRequired) return 0;
  return milesRequired * (search.adults + search.children);
}

function passengerCountsChanged(previous: SearchDraft | null, next: SearchDraft): boolean {
  if (!previous) return false;
  return previous.adults !== next.adults || previous.children !== next.children || previous.infants !== next.infants;
}

export function SearchResultsPage() {
  const query = useQuery();
  const queryKey = query.toString();
  const navigate = useNavigate();
  const {
    search: draftSearch,
    outbound,
    inbound,
    setSearch,
    setOutbound,
    setInbound,
    setPassengers
  } = useBookingDraft();
  const [search, setSearchState] = useState<SearchDraft>(() => parseSearchDraft(query));
  const [leg, setLeg] = useState<Leg>("outbound");
  const [activeDate, setActiveDate] = useState<{ outbound: string; inbound: string }>({
    outbound: query.get("depart") ?? "",
    inbound: query.get("return") ?? ""
  });
  const [data, setData] = useState<FlightSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const previousSearchRef = useRef<SearchDraft | null>(draftSearch);

  const runSearch = async (targetSearch: SearchDraft, targetLeg: Leg, date: string) => {
    setLoading(true);
    setError(null);
    const request = makeSearchQuery(targetSearch, targetLeg, date);
    try {
      const response = await searchFlights(request.toString());
      setData(response);
      setActiveDate((prev) => ({ ...prev, [targetLeg]: date }));
      if (targetLeg === "outbound") {
        setSearch({
          ...targetSearch,
          depart: date
        });
      } else {
        setSearch({
          ...targetSearch,
          returnDate: date
        });
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Unable to search flights",
        traceId: (err as { traceId?: string })?.traceId
      });
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const parsed = parseSearchDraft(query);
    setSearchState(parsed);
    setLeg("outbound");
    if (passengerCountsChanged(previousSearchRef.current, parsed)) {
      setPassengers([]);
    }
    previousSearchRef.current = parsed;
    setSearch(parsed);
    setOutbound(null);
    setInbound(null);
    setActiveDate({ outbound: parsed.depart, inbound: parsed.returnDate });
    void runSearch(parsed, "outbound", parsed.depart);
  }, [queryKey, query, setInbound, setOutbound, setPassengers, setSearch]);

  const onSelectFare = async (flight: FlightOption, fare: Fare) => {
    const selection = {
      flightNo: flight.flightNo,
      date: data?.query.date ?? activeDate[leg],
      fareFamily: fare.fareFamily,
      price: fare.price,
      milesRequired: fare.milesRequired
    };

    if (leg === "outbound") {
      setOutbound(selection);
      if (search.trip === "return" && search.returnDate) {
        setLeg("inbound");
        await runSearch(search, "inbound", activeDate.inbound || search.returnDate);
        return;
      }
      navigate("/booking/passengers");
      return;
    }

    setInbound(selection);
    navigate("/booking/passengers");
  };

  const isReturn = search.trip === "return";
  const readyToContinue = Boolean(outbound) && (!isReturn || Boolean(inbound));
  const estimatedTotal =
    (outbound ? fareTotal(outbound, search) : 0) +
    (inbound ? fareTotal(inbound, search) : 0);
  const estimatedMiles =
    (outbound ? milesTotal(outbound.milesRequired, search) : 0) +
    (inbound ? milesTotal(inbound.milesRequired, search) : 0);

  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.stepHeader}>
        <h1>Select flights</h1>
        <ol>
          <li className={styles.activeStep}>1. Select flights</li>
          <li>2. Passengers</li>
          <li>3. Payment</li>
          <li>4. Confirmation</li>
        </ol>
      </header>

      <p className={styles.legLabel}>
        {leg === "outbound" ? "Outbound selection" : "Return selection"}
        {leg === "inbound" ? ` · ${search.to} to ${search.from}` : ` · ${search.from} to ${search.to}`}
      </p>

      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {loading ? (
        <div className={styles.skeletonGrid} aria-label="Flight results loading">
          {[1, 2, 3].map((id) => (
            <div key={id} className={styles.skeletonCard} />
          ))}
        </div>
      ) : null}

      {data ? (
        <>
          <div className={styles.dateStrip}>
            {data.dateStrip.map((item) => (
              <button
                type="button"
                key={item.date}
                disabled={!item.available}
                className={item.date === data.query.date ? styles.dateActive : styles.dateCell}
                onClick={() => {
                  if (item.available) {
                    void runSearch(search, leg, item.date);
                  }
                }}
              >
                <strong>{formatDateChip(item.date)}</strong>
                <span>
                  {item.available
                    ? data.query.redeem
                      ? formatMiles(item.lowestMiles ?? 0)
                      : formatSGD(item.lowestPrice ?? 0)
                    : "Unavailable"}
                </span>
              </button>
            ))}
          </div>
          {data.flights.length === 0 ? <p>No flights available for this route and date.</p> : null}
          <div className={styles.flightList}>
            {data.flights.map((flight) => (
              <article key={flight.flightId} className={styles.flightCard}>
                <header className={styles.flightHeader}>
                  <strong>{flight.flightNo}</strong>
                  <span>{flight.origin} → {flight.destination}</span>
                  <span>
                    {formatIsoOffsetTime(flight.departure)} → {formatIsoOffsetTime(flight.arrival)}
                  </span>
                  <span>{formatDuration(flight.durationMinutes)}</span>
                  <span>Non-stop · {flight.aircraft}</span>
                </header>
                <div className={styles.faresRow}>
                  {flight.fares.map((fare) => (
                    <div key={fare.fareFamily} className={styles.fareCard}>
                      <strong>{fare.fareName}</strong>
                      <span>
                        {data.query.redeem ? `${formatMiles(fare.milesRequired ?? 0)} + ${formatSGD(fareTotal(fare, search))} taxes` : formatSGD(fareTotal(fare, search))}
                      </span>
                      <small>Baggage {fare.baggageKg}kg · {fare.refundable ? "Refundable" : "Non-refundable"}</small>
                      <small>{fare.changeFee === null ? "Changes not permitted" : `Change fee ${formatSGD(fare.changeFee)}`}</small>
                      <small>Miles earned {fare.milesEarned * (search.adults + search.children)}</small>
                      {fare.seatsLeft <= 3 ? <span className="pill">Only {fare.seatsLeft} seats left</span> : null}
                      <button type="button" className="btn btn-primary" onClick={() => void onSelectFare(flight, fare)}>
                        {leg === "outbound" && isReturn ? "Select outbound" : "Select"}
                      </button>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      ) : null}

      <div className={styles.summaryBar}>
        <div>
          <strong>Selected</strong>
          <p>
            Outbound: {outbound ? `${outbound.flightNo} (${outbound.fareFamily})` : "Not selected"}
            {isReturn ? ` · Return: ${inbound ? `${inbound.flightNo} (${inbound.fareFamily})` : "Not selected"}` : ""}
          </p>
        </div>
        <div>
          {search.redeem ? (
            <strong>{formatMiles(estimatedMiles)} + {formatSGD(estimatedTotal)} taxes</strong>
          ) : (
            <strong>{formatSGD(estimatedTotal)}</strong>
          )}
        </div>
        <button type="button" className="btn btn-primary" disabled={!readyToContinue} onClick={() => navigate("/booking/passengers")}>
          Continue
        </button>
      </div>
    </div>
  );
}
