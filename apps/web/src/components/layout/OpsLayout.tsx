import { Link } from "react-router";

export function OpsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header style={{ background: "var(--color-primary)", color: "white", padding: "16px 0" }}>
        <div className="container" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>Chaos Lab</h1>
            <small>Inspired by Chaos Monkey — break things on purpose, then find them in Splunk</small>
          </div>
          <Link to="/" style={{ color: "white" }}>
            Back to site
          </Link>
        </div>
      </header>
      <main className="container" style={{ padding: "24px 0 48px" }}>
        {children}
      </main>
    </>
  );
}
