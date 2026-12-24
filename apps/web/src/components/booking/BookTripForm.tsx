import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import type { Cabin } from "../../api/types";
import { todayInSingapore } from "../../lib/format";
import { AirportAutocomplete } from "./AirportAutocomplete";
import styles from "./BookTripForm.module.css";

interface Errors {
  to?: string;
  infant?: string;
  returnDate?: string;
  passengers?: string;
}

function nextDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(date);
}

function passengerSummary(adults: number, children: number, infants: number): string {
  const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
  if (children > 0) parts.push(`${children} child${children === 1 ? "" : "ren"}`);
  if (infants > 0) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export function BookTripForm() {
  const navigate = useNavigate();
  const [trip, setTrip] = useState<"oneway" | "return">("return");
  const [redeem, setRedeem] = useState(false);
  const [from, setFrom] = useState("SIN");
  const [to, setTo] = useState("");
  const [depart, setDepart] = useState(todayInSingapore());
  const [returnDate, setReturnDate] = useState(nextDays(7));
  const [cabin, setCabin] = useState<Cabin>("economy");
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [openPassengers, setOpenPassengers] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  const totalPassengers = useMemo(() => adults + children + infants, [adults, children, infants]);

  const validate = (): boolean => {
    const next: Errors = {};
    if (!to) {
      next.to = "Destination is required";
    } else if (to === from) {
      next.to = "Destination must be different from origin";
    }
    if (infants > adults) {
      next.infant = "Infants cannot exceed adults";
    }
    if (trip === "return" && returnDate < depart) {
      next.returnDate = "Return date must be on or after departure";
    }
    if (totalPassengers > 9 || adults + children > 9) {
      next.passengers = "Adults and children cannot exceed 9 passengers";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const updateCount = (kind: "adult" | "child" | "infant", delta: -1 | 1) => {
    if (kind === "adult") {
      const next = Math.min(9, Math.max(1, adults + delta));
      setAdults(next);
      if (infants > next) setInfants(next);
      return;
    }
    if (kind === "child") {
      const next = Math.min(8, Math.max(0, children + delta));
      const projected = adults + next + infants;
      if (projected <= 9) setChildren(next);
      return;
    }
    const next = Math.min(adults, Math.max(0, infants + delta));
    const projected = adults + children + next;
    if (projected <= 9) setInfants(next);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    const params = new URLSearchParams({
      from,
      to,
      depart,
      return: trip === "return" ? returnDate : "",
      trip,
      cabin,
      adults: String(adults),
      children: String(children),
      infants: String(infants),
      redeem: String(redeem)
    });
    navigate(`/booking/search?${params.toString()}`);
  };

  return (
    <form onSubmit={submit} aria-label="book-trip-form" className={styles.form}>
      <div className={styles.topRow}>
        <fieldset className={styles.tripType}>
          <label>
            <input type="radio" checked={trip === "return"} onChange={() => setTrip("return")} /> Return
          </label>
          <label>
            <input type="radio" checked={trip === "oneway"} onChange={() => setTrip("oneway")} /> One-way
          </label>
        </fieldset>
        <label className={styles.redeemToggle}>
          <input type="checkbox" checked={redeem} onChange={(event) => setRedeem(event.target.checked)} />
          Redeem flights with StraitsMiles
        </label>
      </div>

      <div className={styles.fieldsRow}>
        <AirportAutocomplete label="From" value={from} onSelect={setFrom} required />
        <button
          type="button"
          className={styles.swapButton}
          aria-label="Swap origin and destination"
          onClick={() => {
            const currentFrom = from;
            setFrom(to || currentFrom);
            setTo(currentFrom);
          }}
        >
          ⇄
        </button>
        <AirportAutocomplete label="To" value={to} onSelect={setTo} required />
        <label className={styles.fieldLabel}>
          Depart
          <input
            type="date"
            value={depart}
            min={todayInSingapore()}
            onChange={(event) => setDepart(event.target.value)}
            aria-label="Depart"
            className={styles.dateInput}
          />
        </label>
        {trip === "return" ? (
          <label className={styles.fieldLabel}>
            Return
            <input
              type="date"
              value={returnDate}
              min={depart}
              onChange={(event) => setReturnDate(event.target.value)}
              aria-label="Return"
              className={styles.dateInput}
            />
          </label>
        ) : null}
        <label className={styles.fieldLabel}>
          Cabin class
          <select value={cabin} onChange={(event) => setCabin(event.target.value as Cabin)} aria-label="Cabin class" className={styles.selectInput}>
            <option value="economy">Economy</option>
            <option value="premium_economy">Premium Economy</option>
            <option value="business">Business</option>
            <option value="first">First</option>
          </select>
        </label>
        <div className={styles.passengerField}>
          <span className={styles.fieldLegend}>Passengers</span>
          <button type="button" className={styles.passengerButton} onClick={() => setOpenPassengers((prev) => !prev)}>
            {passengerSummary(adults, children, infants)}
          </button>
          {openPassengers ? (
            <div className={styles.passengerPopover}>
              {[
                { label: "Adults", key: "adult", min: 1, value: adults },
                { label: "Children", key: "child", min: 0, value: children },
                { label: "Infants", key: "infant", min: 0, value: infants }
              ].map((row) => (
                <div key={row.label} className={styles.passengerRow}>
                  <span>{row.label}</span>
                  <div className={styles.counter}>
                    <button
                      type="button"
                      onClick={() => updateCount(row.key as "adult" | "child" | "infant", -1)}
                      disabled={row.value <= row.min}
                    >
                      −
                    </button>
                    <strong>{row.value}</strong>
                    <button type="button" onClick={() => updateCount(row.key as "adult" | "child" | "infant", 1)}>
                      +
                    </button>
                  </div>
                </div>
              ))}
              <small>Total passengers: {totalPassengers} (max 9)</small>
            </div>
          ) : null}
        </div>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </div>

      {errors.to ? <small className={styles.error}>{errors.to}</small> : null}
      {errors.returnDate ? <small className={styles.error}>{errors.returnDate}</small> : null}
      {errors.infant ? <small className={styles.error}>{errors.infant}</small> : null}
      {errors.passengers ? <small className={styles.error}>{errors.passengers}</small> : null}
    </form>
  );
}
