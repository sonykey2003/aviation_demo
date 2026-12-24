import { Link } from "react-router";
import { brand } from "../brand";

export function StraitsMilesPage() {
  return (
    <div className="onDark" style={{ background: "var(--color-primary)", color: "white", padding: "56px 0" }}>
      <div className="container" style={{ display: "grid", gap: 20 }}>
        <h1>{brand.loyaltyName}</h1>
        <p>Earn and redeem miles with every journey.</p>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))" }}>
          {brand.tiers.map((tier) => (
            <article key={tier.id} style={{ border: "1px solid rgba(255,255,255,.35)", borderRadius: 8, padding: 12 }}>
              <strong>{tier.name}</strong>
              <p>{tier.threshold.toLocaleString("en-SG")} miles</p>
            </article>
          ))}
        </div>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))" }}>
          <article style={{ border: "1px solid rgba(255,255,255,.35)", borderRadius: 8, padding: 12 }}>
            <strong>How to earn</strong>
            <p style={{ marginTop: 6 }}>Earn miles on eligible fares, bonus campaigns and selected partner services.</p>
          </article>
          <article style={{ border: "1px solid rgba(255,255,255,.35)", borderRadius: 8, padding: 12 }}>
            <strong>How to redeem</strong>
            <p style={{ marginTop: 6 }}>Use miles for award flights, cabin upgrades and curated travel privileges.</p>
          </article>
        </div>
        <article style={{ background: "white", color: "var(--color-text)", borderRadius: 8, padding: 12 }}>
          <strong>Demo accounts</strong>
          <ul>
            <li>SM10000001</li>
            <li>SM10000002</li>
            <li>SM10000003</li>
            <li>SM10000004</li>
            <li>SM10000005</li>
          </ul>
          <small>password: see presenter notes (default in .env.example)</small>
        </article>
        <Link to="/straitsmiles/login" className="btn btn-primary" style={{ width: "fit-content", display: "inline-flex", alignItems: "center" }}>
          Log in
        </Link>
      </div>
    </div>
  );
}
