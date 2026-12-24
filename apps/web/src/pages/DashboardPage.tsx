import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { activity, me, redeem, trips } from "../api/endpoints";
import type { Activity, Booking, Member } from "../api/types";
import { brand } from "../brand";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { formatMiles, todayInSingapore } from "../lib/format";
import { useAuth } from "../state/AuthContext";

const upgradeCosts: Record<string, number> = {
  premium_economy: 15000,
  business: 35000,
  first: 60000
};

function nextCabin(cabin: string): string | null {
  if (cabin === "economy") return "premium_economy";
  if (cabin === "premium_economy") return "business";
  if (cabin === "business") return "first";
  return null;
}

function prettyCabin(cabin: string): string {
  return cabin.replaceAll("_", " ");
}

function prettyTier(tierId: string): string {
  return brand.tiers.find((tier) => tier.id === tierId)?.name ?? tierId;
}

export function DashboardPage() {
  const { member, logout, updateMember } = useAuth();
  const defaultRedeemDepart = todayInSingapore();
  const [tripList, setTripList] = useState<Booking[]>([]);
  const [rows, setRows] = useState<Activity[]>([]);
  const [notice, setNotice] = useState<string>("");
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const refresh = async () => {
    try {
      const [profile, tripResponse, activityResponse] = await Promise.all([me(), trips(), activity()]);
      updateMember(profile);
      setTripList(tripResponse.trips);
      setRows(activityResponse.activity);
      setError(null);
    } catch (err) {
      setError({ message: (err as Error).message, traceId: (err as { traceId?: string })?.traceId });
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const progress = useMemo(() => {
    if (!member) return 0;
    if (!member.nextTier || !member.tierMilesToNext) return 100;
    const nextThreshold = brand.tiers.find((tier) => tier.id === member.nextTier)?.threshold ?? member.tierMiles + member.tierMilesToNext;
    const currentThreshold = brand.tiers.find((tier) => tier.id === member.tier)?.threshold ?? 0;
    const range = Math.max(1, nextThreshold - currentThreshold);
    return Math.max(0, Math.min(100, ((member.tierMiles - currentThreshold) / range) * 100));
  }, [member]);

  if (!member) {
    return (
      <div className="container" style={{ padding: "24px 0" }}>
        <p>Please log in to view your StraitsMiles dashboard.</p>
        <Link to="/straitsmiles/login">Log in</Link>
      </div>
    );
  }

  const tierColor = brand.tiers.find((tier) => tier.id === member.tier)?.color ?? "#0b1f4b";

  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <h1>Welcome back, {member.firstName}</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      {notice ? <p>{notice}</p> : null}
      <article style={{ border: "1px solid var(--color-border)", borderRadius: 8, overflow: "hidden" }}>
        <div style={{ background: tierColor, color: "#fff", padding: "8px 12px" }}>{member.tierName}</div>
        <div style={{ padding: 12, display: "grid", gap: 8 }}>
          <strong>{member.memberId}</strong>
          <p>{formatMiles(member.milesBalance)}</p>
          <div style={{ height: 8, borderRadius: 999, background: "var(--color-primary-soft)", overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: "var(--color-accent)" }} />
          </div>
          <p>
            {member.nextTier
              ? `${member.tierMilesToNext ?? 0} tier miles to ${prettyTier(member.nextTier)}`
              : "Top tier achieved"}
          </p>
        </div>
      </article>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link
          className="btn btn-primary"
          to={`/booking/search?from=SIN&to=LHR&depart=${defaultRedeemDepart}&return=&trip=oneway&cabin=economy&adults=1&children=0&infants=0&redeem=true`}
        >
          Redeem flights
        </Link>
        <a className="btn btn-secondary" href="#upgrades">
          Upgrade a trip
        </a>
        <button type="button" className="btn btn-secondary" onClick={logout}>
          Logout
        </button>
      </div>
      <section id="upgrades">
        <h2>Upcoming trips</h2>
        <div style={{ display: "grid", gap: 8 }}>
          {tripList.map((trip) => {
            const cabin = trip.segments[0]?.cabin ?? "economy";
            const next = nextCabin(cabin);
            return (
              <article key={trip.pnr} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 12 }}>
                <strong>
                  {trip.pnr} · {trip.segments.map((s) => `${s.origin}→${s.destination}`).join(" / ")}
                </strong>
                <p>Current cabin: {prettyCabin(cabin)}</p>
                {next ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ marginTop: 8, height: 36 }}
                    onClick={() =>
                      void redeem({ type: "upgrade", pnr: trip.pnr, toCabin: next })
                        .then(async () => {
                          setNotice(`Upgrade to ${prettyCabin(next)} confirmed for ${trip.pnr}.`);
                          await refresh();
                        })
                        .catch((err) => setError({ message: err.message, traceId: err.traceId }))
                    }
                  >
                    Upgrade to {prettyCabin(next)} for {formatMiles(upgradeCosts[next])}
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
      <section>
        <h2>Activity</h2>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Description</th>
              <th>Miles</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.activityId}>
                <td>{new Date(row.date).toLocaleDateString("en-SG")}</td>
                <td>{row.type}</td>
                <td>{row.description}</td>
                <td>{row.miles}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
