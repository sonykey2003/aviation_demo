import { useMemo, useState } from "react";
import { Link } from "react-router";
import { brand } from "../../brand";
import { useAuth } from "../../state/AuthContext";
import { ChatWidget } from "../widgets/ChatWidget";
import { Logo } from "./Logo";
import styles from "./Layout.module.css";

type NavItem = {
  label: string;
  to: string;
  groups: Array<{ title: string; links: Array<{ label: string; to: string }> }>;
  promo: { title: string; text: string; to: string };
};

const navItems: NavItem[] = [
  {
    label: "Plan travel",
    to: "/",
    groups: [
      { title: "Book", links: [{ label: "Book flights", to: "/" }, { label: "Deals", to: "/deals" }, { label: "Destinations", to: "/destinations" }] },
      { title: "Manage", links: [{ label: "Manage booking", to: "/manage" }, { label: "Check-in", to: "/checkin" }, { label: "Flight status", to: "/flight-status" }] }
    ],
    promo: { title: "Year-end escapes", text: "Fares from SGD 188 to favourite holiday cities.", to: "/deals" }
  },
  {
    label: "Travel info",
    to: "/travel-info",
    groups: [{ title: "Before you fly", links: [{ label: "Travel advisories", to: "/travel-info" }, { label: "Check-in", to: "/checkin" }, { label: "Baggage", to: "/travel-info" }] }],
    promo: { title: "Travel readiness", text: "Review baggage and check-in windows before you fly.", to: "/travel-info" }
  },
  {
    label: "Experience",
    to: "/experience",
    groups: [{ title: "Onboard", links: [{ label: "Our cabins", to: "/experience" }, { label: "Dining", to: "/experience" }, { label: "Lounges", to: "/experience" }] }],
    promo: { title: "Cabin comfort", text: "Discover thoughtful spaces from Economy to Suites.", to: "/experience" }
  },
  {
    label: "StraitsMiles",
    to: "/straitsmiles",
    groups: [{ title: "Loyalty", links: [{ label: "About StraitsMiles", to: "/straitsmiles" }, { label: "Tiers", to: "/straitsmiles" }, { label: "Log in", to: "/straitsmiles/login" }] }],
    promo: { title: "Earn and redeem", text: "Use miles for flights, upgrades and extras.", to: "/straitsmiles/dashboard" }
  },
  {
    label: "Deals",
    to: "/deals",
    groups: [{ title: "Offers", links: [{ label: "Deals from Singapore", to: "/deals" }, { label: "Explore destinations", to: "/destinations" }, { label: "Redeem miles", to: "/straitsmiles/dashboard" }] }],
    promo: { title: "Limited-time offers", text: "Curated fare deals refreshed regularly.", to: "/deals" }
  }
];

const siteSearchLinks = [
  { label: "Book flights", to: "/" },
  { label: "Manage booking", to: "/manage" },
  { label: "Flight status", to: "/flight-status" },
  { label: "Travel advisories", to: "/travel-info" },
  { label: "StraitsMiles", to: "/straitsmiles" }
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { member, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const utilityGreeting = useMemo(() => {
    if (!member) return null;
    return `Hi, ${member.firstName} · ${member.milesBalance.toLocaleString("en-SG")} miles`;
  }, [member]);

  return (
    <>
      <div className={styles.utilityBar}>
        <div className={`container ${styles.utilityInner}`}>
          <label className={styles.countrySelector}>
            <span className="sr-only">Country and language</span>
            <select defaultValue={brand.countryLabel} aria-label="Country and language">
              <option>Singapore – English</option>
              <option>Australia – English</option>
              <option>United Kingdom – English</option>
            </select>
          </label>
          <div className={styles.utilityActions}>
            <Link to="/straitsmiles">{brand.loyaltyName}</Link>
            {utilityGreeting ? <span>{utilityGreeting}</span> : <Link to="/straitsmiles/login">Log in / Sign up</Link>}
            <button type="button" className={styles.searchIcon} aria-label="Search site" onClick={() => setSearchOpen(true)}>
              ⌕
            </button>
          </div>
        </div>
      </div>

      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <Link to="/" aria-label="Straits Air home">
            <Logo />
          </Link>
          <button type="button" className={styles.hamburger} aria-label="Open menu" onClick={() => setMobileOpen((prev) => !prev)}>
            ☰
          </button>
          <nav className={styles.desktopNav} aria-label="Primary">
            {navItems.map((item) => (
              <div className={styles.navItem} key={item.label}>
                <Link to={item.to}>{item.label}</Link>
                <div className={styles.megaMenu}>
                  <div className={styles.menuColumns}>
                    {item.groups.map((group) => (
                      <div key={group.title}>
                        <strong>{group.title}</strong>
                        <ul>
                          {group.links.map((link) => (
                            <li key={link.to + link.label}>
                              <Link to={link.to}>{link.label}</Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    <Link to={item.promo.to} className={styles.menuPromo}>
                      <strong>{item.promo.title}</strong>
                      <p>{item.promo.text}</p>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </nav>
          {member ? (
            <details className={styles.avatarMenu}>
              <summary>{member.firstName}</summary>
              <div>
                <Link to="/straitsmiles/dashboard">Dashboard</Link>
                <button type="button" onClick={logout}>
                  Logout
                </button>
              </div>
            </details>
          ) : (
            <Link to="/straitsmiles/login" className={styles.loginButton}>
              Log in
            </Link>
          )}
        </div>
      </header>

      <aside
        className={mobileOpen ? styles.mobileDrawerOpen : styles.mobileDrawer}
        aria-label="Mobile menu"
        aria-hidden={!mobileOpen}
        hidden={!mobileOpen}
      >
        <div className={styles.mobileHeader}>
          <strong>Menu</strong>
          <button type="button" onClick={() => setMobileOpen(false)}>
            Close
          </button>
        </div>
        <div className={styles.mobileLinks}>
          {navItems.map((item) => (
            <Link key={item.label} to={item.to} onClick={() => setMobileOpen(false)}>
              {item.label}
            </Link>
          ))}
          <Link to="/straitsmiles/login" onClick={() => setMobileOpen(false)}>
            Log in / Sign up
          </Link>
        </div>
      </aside>

      {searchOpen ? (
        <div className={styles.searchOverlay} role="dialog" aria-modal="true" aria-label="Site search">
          <div className={styles.searchPanel}>
            <div className={styles.searchHeader}>
              <strong>Search shortcuts</strong>
              <button type="button" onClick={() => setSearchOpen(false)}>
                Close
              </button>
            </div>
            <div className={styles.searchLinks}>
              {siteSearchLinks.map((item) => (
                <Link key={item.to + item.label} to={item.to} onClick={() => setSearchOpen(false)}>
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <main>{children}</main>

      <footer className={`${styles.footer} onDark`}>
        <div className="container">
          <div className={styles.footerColumns}>
            <div>
              <strong>About Straits Air</strong>
              <Link to="/experience">About us</Link>
              <Link to="/experience">Newsroom</Link>
              <Link to="/experience">Careers</Link>
              <Link to="/experience">Sustainability</Link>
            </div>
            <div>
              <strong>Help</strong>
              <Link to="/travel-info">Contact us</Link>
              <Link to="/travel-info">FAQs</Link>
              <Link to="/travel-info">Feedback</Link>
              <Link to="/travel-info">Accessibility</Link>
            </div>
            <div>
              <strong>Plan & book</strong>
              <Link to="/">Book flights</Link>
              <Link to="/manage">Manage booking</Link>
              <Link to="/checkin">Check-in</Link>
              <Link to="/flight-status">Flight status</Link>
            </div>
            <div>
              <strong>StraitsMiles</strong>
              <Link to="/straitsmiles">Join</Link>
              <Link to="/straitsmiles">Earn miles</Link>
              <Link to="/straitsmiles/dashboard">Redeem miles</Link>
              <Link to="/straitsmiles">Tiers</Link>
            </div>
          </div>
          <div className={styles.socialRow} aria-label="Social links">
            {["f", "in", "x", "▶", "◎"].map((glyph) => (
              <button key={glyph} type="button" aria-label="Social channel">
                {glyph}
              </button>
            ))}
          </div>
          <div className={styles.legalRow}>
            <small>{brand.legal.copyright}</small>
            <div>
              <Link to="/travel-info">Privacy</Link>
              <Link to="/travel-info">Terms of use</Link>
              <Link to="/travel-info">Cookie settings</Link>
              <Link to="/travel-info">Site map</Link>
              <span>{brand.countryLabel}</span>
            </div>
          </div>
        </div>
      </footer>

      <ChatWidget />
    </>
  );
}
