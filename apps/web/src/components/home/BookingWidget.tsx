import { useState } from "react";
import { useNavigate } from "react-router";
import { todayInSingapore } from "../../lib/format";
import { BookTripForm } from "../booking/BookTripForm";
import styles from "./BookingWidget.module.css";

type Tab = "book" | "manage" | "checkin" | "status";

function nextDayLabel(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(date);
}

export function BookingWidget() {
  const [tab, setTab] = useState<Tab>("book");
  const navigate = useNavigate();
  const [pnr, setPnr] = useState("");
  const [lastName, setLastName] = useState("");
  const [flightNo, setFlightNo] = useState("SX318");
  const [statusMode, setStatusMode] = useState<"flight" | "route">("flight");
  const [from, setFrom] = useState("SIN");
  const [to, setTo] = useState("LHR");
  const [date, setDate] = useState(todayInSingapore());

  return (
    <section className={styles.widget}>
      <div role="tablist" aria-label="Booking tabs" className={styles.tabList}>
        {[
          ["book", "Book trip"],
          ["manage", "Manage booking"],
          ["checkin", "Check-in"],
          ["status", "Flight status"]
        ].map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              type="button"
              key={id}
              role="tab"
              aria-selected={active}
              aria-controls={`booking-panel-${id}`}
              id={`booking-tab-${id}`}
              className={active ? styles.tabActive : styles.tab}
              onClick={() => setTab(id as Tab)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`booking-panel-${tab}`}
        aria-labelledby={`booking-tab-${tab}`}
        className={styles.panel}
      >
        {tab === "book" ? <BookTripForm /> : null}
        {tab === "manage" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              navigate(`/manage/${pnr.toUpperCase()}?lastName=${encodeURIComponent(lastName)}`);
            }}
            className={styles.inlineForm}
          >
            <input value={pnr} onChange={(event) => setPnr(event.target.value)} placeholder="PNR" required />
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" required />
            <button type="submit" className="btn btn-primary">
              Find booking
            </button>
          </form>
        ) : null}
        {tab === "checkin" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              navigate(`/checkin?pnr=${pnr.toUpperCase()}&lastName=${encodeURIComponent(lastName)}`);
            }}
            className={styles.inlineForm}
          >
            <input value={pnr} onChange={(event) => setPnr(event.target.value)} placeholder="PNR" required />
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" required />
            <button type="submit" className="btn btn-primary">
              Start check-in
            </button>
          </form>
        ) : null}
        {tab === "status" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const params =
                statusMode === "flight"
                  ? `flightNo=${encodeURIComponent(flightNo.toUpperCase())}&date=${date}`
                  : `from=${encodeURIComponent(from.toUpperCase())}&to=${encodeURIComponent(to.toUpperCase())}&date=${date}`;
              navigate(`/flight-status?${params}`);
            }}
            className={styles.statusForm}
          >
            <div className={styles.modePills}>
              <button type="button" className={statusMode === "flight" ? styles.modeActive : styles.mode} onClick={() => setStatusMode("flight")}>
                By flight number
              </button>
              <button type="button" className={statusMode === "route" ? styles.modeActive : styles.mode} onClick={() => setStatusMode("route")}>
                By route
              </button>
            </div>
            {statusMode === "flight" ? (
              <input value={flightNo} onChange={(event) => setFlightNo(event.target.value)} placeholder="Flight number" required />
            ) : (
              <>
                <input value={from} onChange={(event) => setFrom(event.target.value)} placeholder="From" required />
                <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="To" required />
              </>
            )}
            <input type="date" value={date} min={nextDayLabel(-1)} onChange={(event) => setDate(event.target.value)} />
            <button type="submit" className="btn btn-primary">
              Check status
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
}
