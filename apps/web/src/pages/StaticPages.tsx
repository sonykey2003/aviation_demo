import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { getAirports, getDeals } from "../api/endpoints";
import type { Airport, DealsResponse } from "../api/types";
import { brand } from "../brand";
import { DestinationArt } from "../components/home/Sections";
import { formatSGD } from "../lib/format";
import styles from "./StaticPages.module.css";

export function DealsPage() {
  const [deals, setDeals] = useState<DealsResponse["deals"]>([]);

  useEffect(() => {
    void getDeals("SIN", 12)
      .then((response) => setDeals(response.deals))
      .catch(() => setDeals([]));
  }, []);

  return (
    <div className={`container ${styles.page}`}>
      <h1>Deals</h1>
      <p>Explore current deals from Singapore and across our network.</p>
      <div className={styles.dealGrid}>
        {deals.map((deal) => (
          <Link
            key={deal.dealId}
            className={styles.cardLink}
            to={`/booking/search?from=SIN&to=${deal.destination}&depart=${deal.travelFrom}&trip=oneway&cabin=${deal.cabin}&adults=1&children=0&infants=0&redeem=false`}
          >
            <DestinationArt theme={deal.theme} />
            <strong>
              {deal.destinationCity}, {deal.country}
            </strong>
            <span>From {formatSGD(deal.fromPrice)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function DestinationsPage() {
  const [airports, setAirports] = useState<Airport[]>([]);

  useEffect(() => {
    void getAirports()
      .then((response) => setAirports(response.airports))
      .catch(() => setAirports([]));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Airport[]>();
    for (const airport of airports.filter((row) => !row.isHub && row.code !== brand.hubAirport)) {
      const current = map.get(airport.region) ?? [];
      current.push(airport);
      map.set(airport.region, current);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [airports]);

  return (
    <div className={`container ${styles.page}`}>
      <h1>Destinations</h1>
      <p>Explore destinations grouped by region from our hub in Singapore.</p>
      <div className={styles.regionGroups}>
        {grouped.map(([region, rows]) => (
          <section key={region}>
            <h2>{region}</h2>
            <div className={styles.tileGrid}>
              {rows.slice(0, 8).map((airport, index) => (
                <Link
                  key={airport.code}
                  className={styles.cardLink}
                  to={`/booking/search?from=SIN&to=${airport.code}&depart=${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(new Date())}&trip=oneway&cabin=economy&adults=1&children=0&infants=0&redeem=false`}
                >
                  <DestinationArt theme={["dusk", "ocean", "sakura", "desert", "alpine", "harbour", "jungle", "aurora"][index % 8]} />
                  <strong>{airport.city}</strong>
                  <span>{airport.country}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ExperiencePage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Experience</h1>
      <p>Every cabin is designed for gracious comfort and thoughtful service.</p>
      <div className={styles.cabinGrid}>
        {[
          ["Suites / First", "Private suites, lounge access and curated dining."],
          ["Business", "Direct aisle access, lie-flat beds and priority services."],
          ["Premium Economy", "Extra comfort with elevated amenities and dining."],
          ["Economy", "Generous space, warm hospitality and inflight entertainment."]
        ].map(([title, copy], index) => (
          <article key={title} className={styles.cabinCard}>
            <DestinationArt theme={["dusk", "harbour", "alpine", "ocean"][index]} />
            <strong>{title}</strong>
            <p>{copy}</p>
          </article>
        ))}
      </div>
      <section>
        <h2>Dining</h2>
        <p>Seasonal regional menus are designed to suit every stage of your journey.</p>
      </section>
      <section>
        <h2>Lounges</h2>
        <p>Enjoy calm spaces with shower suites, work zones and local-inspired refreshments.</p>
      </section>
    </div>
  );
}

export function TravelInfoPage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Travel info</h1>
      <section>
        <h2>Travel advisories</h2>
        <ul className={styles.list}>
          <li>Check-in for flights from Singapore opens 48 hours before departure.</li>
          <li>Arrive early during peak holiday periods for document checks.</li>
          <li>Some destinations may require additional arrival forms.</li>
        </ul>
      </section>
      <section>
        <h2>Baggage allowance</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Cabin</th>
              <th>Checked baggage</th>
              <th>Carry-on</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Economy</td>
              <td>20 / 25 kg</td>
              <td>7 kg</td>
            </tr>
            <tr>
              <td>Premium Economy</td>
              <td>35 kg</td>
              <td>7 kg</td>
            </tr>
            <tr>
              <td>Business</td>
              <td>40 kg</td>
              <td>2 × 7 kg</td>
            </tr>
            <tr>
              <td>Suites / First</td>
              <td>50 kg</td>
              <td>2 × 7 kg</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Page not found</h1>
      <p>We could not find this page.</p>
      <Link to="/">Return home</Link>
    </div>
  );
}
