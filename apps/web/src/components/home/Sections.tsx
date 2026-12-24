import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import type { DealsResponse } from "../../api/types";
import { brand } from "../../brand";
import { formatSGD } from "../../lib/format";
import styles from "./Sections.module.css";

const advisories = [
  "Check-in for flights from Singapore opens 48 hours before departure.",
  "Carry-on liquids should be in containers of 100ml or less.",
  "Arrive at least 2 hours before departure for regional flights."
];

const exploreTiles = [
  { city: "Tokyo", country: "Japan", region: "Asia", code: "NRT", theme: "sakura" },
  { city: "Auckland", country: "New Zealand", region: "Oceania", code: "AKL", theme: "harbour" },
  { city: "London", country: "United Kingdom", region: "Europe", code: "LHR", theme: "dusk" },
  { city: "Melbourne", country: "Australia", region: "Oceania", code: "MEL", theme: "desert" },
  { city: "Delhi", country: "India", region: "Asia", code: "DEL", theme: "jungle" },
  { city: "Zurich", country: "Switzerland", region: "Europe", code: "ZRH", theme: "alpine" }
] as const;

const cabinDescriptions = [
  { name: "Suites / First", body: "Private spaces, refined dining and personalised host service." },
  { name: "Business", body: "Lie-flat comfort with direct aisle access and lounge privileges." },
  { name: "Premium Economy", body: "Extra room, elevated dining and thoughtful touches on every sector." },
  { name: "Economy", body: "Spacious seats, warm service and curated inflight entertainment." }
];

function isReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function PromoRotator() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || isReducedMotion()) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % brand.promos.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <div className={styles.promoBox} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <p className={styles.promoText}>{brand.promos[index]}</p>
      <div className={styles.promoDots}>
        {brand.promos.map((promo, promoIndex) => (
          <button
            type="button"
            key={promo}
            className={promoIndex === index ? styles.dotActive : styles.dot}
            aria-label={`Show promo ${promoIndex + 1}`}
            onClick={() => setIndex(promoIndex)}
          />
        ))}
      </div>
    </div>
  );
}

function SkylineArt() {
  return (
    <svg viewBox="0 0 640 280" className={styles.skylineArt} aria-hidden>
      <defs>
        <linearGradient id="skyline-fill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f2b21b" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <circle cx="540" cy="50" r="32" fill="#f2b21b" opacity="0.8" />
      <path d="M0 220h640v60H0z" fill="#081736" opacity="0.7" />
      <path d="M20 220V130h48v90M84 220v-70h34v70M140 220v-110h52v110M206 220v-86h40v86M260 220V95h64v125M338 220v-78h32v78M382 220V112h54v108M450 220v-96h46v96M508 220V148h30v72M550 220V136h58v84" fill="url(#skyline-fill)" />
      <path d="M0 220c66-26 132-26 198 0s132 26 198 0 132-26 244 0" fill="none" stroke="#f7f5f0" strokeOpacity="0.35" strokeWidth="4" />
    </svg>
  );
}

function formatCabinLabel(cabin: string): string {
  return cabin
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function DestinationArt({ theme }: { theme: string }) {
  const palettes = {
    dusk: ["#1b3a7a", "#465d96"],
    ocean: ["#0f4c81", "#2a7ba6"],
    sakura: ["#7d4f83", "#cb7fae"],
    desert: ["#8d5f2d", "#d9a660"],
    alpine: ["#405f7e", "#8ba6bf"],
    harbour: ["#22577a", "#38a3a5"],
    jungle: ["#2f6f53", "#61a46a"],
    aurora: ["#293462", "#4d2c91"],
    default: ["#1b3a7a", "#4a67a1"]
  } as const;
  const palette = palettes[theme as keyof typeof palettes] ?? palettes.default;
  const motif = (() => {
    if (theme === "harbour") {
      return (
        <>
          <path d="M22 84h196" stroke="#f7f5f0" strokeWidth="3" strokeOpacity="0.8" />
          <path d="M34 84l28-28h14l26 28M132 84l24-24h14l22 24" fill="none" stroke="#f7f5f0" strokeWidth="3" />
          <path d="M56 56h72l-36-16z" fill="#f7f5f0" fillOpacity="0.28" />
        </>
      );
    }
    if (theme === "sakura") {
      return (
        <>
          <path d="M28 86h184" stroke="#f7f5f0" strokeWidth="3" strokeOpacity="0.8" />
          <path d="M46 86V44M62 86V50M78 86V42M132 86V52M148 86V46M166 86V54" stroke="#f7f5f0" strokeWidth="3" />
          <circle cx="76" cy="36" r="10" fill="#f7f5f0" fillOpacity="0.35" />
          <circle cx="148" cy="38" r="8" fill="#f7f5f0" fillOpacity="0.3" />
        </>
      );
    }
    if (theme === "ocean") {
      return (
        <>
          <path d="M24 90c22-14 40-14 62 0 24 15 42 15 66 0 22-14 40-14 64 0" fill="none" stroke="#f7f5f0" strokeWidth="4" />
          <path d="M38 74c10-8 22-8 32 0m18 0c10-8 22-8 32 0m20 0c10-8 22-8 32 0" fill="none" stroke="#f7f5f0" strokeWidth="2.5" strokeOpacity="0.8" />
        </>
      );
    }
    if (theme === "jungle") {
      return (
        <>
          <path d="M24 88c20-12 44-12 64 0 20 12 44 12 64 0 20-12 44-12 64 0" fill="none" stroke="#f7f5f0" strokeWidth="3" />
          <path d="M54 88V52M68 88V44M82 88V56M150 88V50M164 88V42M178 88V58" stroke="#f7f5f0" strokeWidth="3" />
          <circle cx="70" cy="36" r="9" fill="#f7f5f0" fillOpacity="0.25" />
          <circle cx="162" cy="34" r="10" fill="#f7f5f0" fillOpacity="0.22" />
        </>
      );
    }
    if (theme === "desert") {
      return (
        <>
          <path d="M18 90c26-20 50-20 76 0 22 17 42 17 64 0 24-19 46-19 64 0" fill="none" stroke="#f7f5f0" strokeWidth="3" />
          <path d="M86 90l18-40 20 40" fill="none" stroke="#f7f5f0" strokeWidth="3" />
          <circle cx="182" cy="34" r="12" fill="#f7f5f0" fillOpacity="0.24" />
        </>
      );
    }
    if (theme === "alpine") {
      return (
        <>
          <path d="M24 90l34-42 30 32 28-38 34 48 24-34 34 34" fill="none" stroke="#f7f5f0" strokeWidth="3" />
          <path d="M24 90h192" stroke="#f7f5f0" strokeWidth="2.5" strokeOpacity="0.7" />
        </>
      );
    }
    if (theme === "aurora") {
      return (
        <>
          <path d="M16 66c24-24 56-24 80 0 22 22 50 22 74 0 22-20 42-20 54 0" fill="none" stroke="#f7f5f0" strokeWidth="3" strokeOpacity="0.9" />
          <path d="M24 88c18-12 34-12 52 0 20 13 38 13 58 0 20-13 38-13 58 0" fill="none" stroke="#f7f5f0" strokeWidth="3" strokeOpacity="0.75" />
        </>
      );
    }
    return (
      <>
        <path d="M28 88V44M52 88V34M78 88V50M106 88V28M134 88V42M164 88V48M194 88V38" stroke="#f7f5f0" strokeWidth="3" />
        <path d="M20 88h202" stroke="#f7f5f0" strokeWidth="2.5" strokeOpacity="0.75" />
      </>
    );
  })();

  return (
    <svg viewBox="0 0 240 120" className={styles.destinationArt} aria-hidden>
      <defs>
        <linearGradient id={`deal-${theme}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette[0]} />
          <stop offset="100%" stopColor={palette[1]} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="240" height="120" rx="12" fill={`url(#deal-${theme})`} />
      <path d="M0 86c46-18 74-18 120 0 42 17 74 17 120 0v34H0z" fill="rgba(255,255,255,0.2)" />
      <circle cx="42" cy="34" r="14" fill="rgba(255,255,255,0.3)" />
      {motif}
    </svg>
  );
}

export function Hero() {
  return (
    <section className={`${styles.hero} onDark`}>
      <div className="container">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.heroKicker}>Welcome aboard {brand.airlineName}</p>
            <h1>{brand.tagline}</h1>
            <p>Elegant journeys from Singapore to the world, shaped around warmth, precision and quiet confidence.</p>
            <PromoRotator />
          </div>
          <SkylineArt />
        </div>
      </div>
    </section>
  );
}

export function DealsSection({
  deals,
  loading
}: {
  deals: DealsResponse["deals"];
  loading: boolean;
}) {
  if (!loading && deals.length === 0) {
    return null;
  }

  return (
    <section className={`container ${styles.sectionSpacing}`}>
      <div className={styles.sectionHeader}>
        <h2>Deals from Singapore</h2>
      </div>
      {loading ? (
        <div className={styles.dealSkeletons} aria-label="Deals loading">
          {[1, 2, 3].map((id) => (
            <div key={id} className={styles.skeletonCard} />
          ))}
        </div>
      ) : (
        <div className={styles.dealGrid}>
          {deals.map((deal) => (
            <Link
              key={deal.dealId}
              to={`/booking/search?from=SIN&to=${deal.destination}&depart=${deal.travelFrom}&trip=oneway&cabin=${deal.cabin}&adults=1&children=0&infants=0&redeem=false`}
              className={styles.dealCard}
            >
              <DestinationArt theme={deal.theme} />
              <div>
                <strong>
                  {deal.destinationCity}, {deal.country}
                </strong>
                <p>{formatCabinLabel(deal.cabin)}</p>
                <p>From {formatSGD(deal.fromPrice)}</p>
                <small>Book by {new Date(`${deal.validUntil}T00:00:00Z`).toLocaleDateString("en-SG", { day: "numeric", month: "short", timeZone: "UTC" })}</small>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ExploreDestinations() {
  const [region, setRegion] = useState<"All" | "Asia" | "Europe" | "Oceania">("All");
  const tiles = useMemo(() => {
    if (region === "All") return exploreTiles;
    return exploreTiles.filter((tile) => tile.region === region);
  }, [region]);

  return (
    <section className={`container ${styles.sectionSpacing}`}>
      <div className={styles.sectionHeader}>
        <h2>Explore destinations</h2>
        <div className={styles.regionChips}>
          {(["All", "Asia", "Europe", "Oceania"] as const).map((value) => (
            <button type="button" key={value} className={region === value ? styles.chipActive : styles.chip} onClick={() => setRegion(value)}>
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.tileGrid}>
        {tiles.map((tile) => (
          <Link
            key={tile.code}
            to={`/booking/search?from=SIN&to=${tile.code}&depart=${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(new Date())}&trip=oneway&cabin=economy&adults=1&children=0&infants=0&redeem=false`}
            className={styles.tile}
          >
            <DestinationArt theme={tile.theme} />
            <strong>{tile.city}</strong>
            <small>{tile.country}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function StraitsMilesBand() {
  return (
    <section className={`${styles.milesBand} onDark`}>
      <div className="container">
        <div className={styles.milesInner}>
          <div>
            <h2>StraitsMiles</h2>
            <p>Travel more often and unlock meaningful rewards at every tier.</p>
            <div className={styles.tierChips}>
              {brand.tiers.map((tier) => (
                <span key={tier.id} className="pill" style={{ borderColor: tier.color }}>
                  {tier.name}
                </span>
              ))}
            </div>
          </div>
          <div className={styles.milesActions}>
            <Link to="/straitsmiles" className="btn btn-primary">
              Join now
            </Link>
            <Link to="/straitsmiles/login" className="btn btn-secondary">
              Log in
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CabinsSection() {
  return (
    <section className={`container ${styles.sectionSpacing}`}>
      <h2>Our cabins</h2>
      <div className={styles.cabinGrid}>
        {cabinDescriptions.map((cabin, index) => (
          <article key={cabin.name} className={styles.cabinCard}>
            <svg viewBox="0 0 120 70" aria-hidden>
              <rect x="6" y="8" width="108" height="54" rx="10" fill="#eef2f8" />
              <path d={`M16 ${48 - index * 6}h88v10H16z`} fill="#0b1f4b" opacity={0.28 + index * 0.12} />
              <circle cx={26 + index * 8} cy={20 + index * 6} r="5" fill="#c9a227" />
            </svg>
            <strong>{cabin.name}</strong>
            <p>{cabin.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AdvisoriesStrip() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % advisories.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className={styles.advisoryStrip}>
      <div className="container">
        <Link to="/travel-info" className={styles.advisoryLink}>
          <span aria-hidden>ℹ</span> {advisories[index]}
        </Link>
      </div>
    </section>
  );
}

export function AppDownloadBand() {
  return (
    <section className={styles.appBand}>
      <div className="container">
        <div className={styles.appBandInner}>
          <div>
            <h2>Take Straits Air with you</h2>
            <p>Check in, manage trips and receive journey updates from your phone.</p>
            <div className={styles.storeButtons}>
              <button type="button" className={styles.storeButton}>
                <span>◉</span> Download on the App Store
              </button>
              <button type="button" className={styles.storeButton}>
                <span>▶</span> Get it on Google Play
              </button>
            </div>
          </div>
          <svg viewBox="0 0 150 280" className={styles.phoneMock} aria-hidden>
            <rect x="10" y="8" width="130" height="264" rx="22" fill="#0b1f4b" />
            <rect x="22" y="26" width="106" height="236" rx="16" fill="#f7f5f0" />
            <path d="M28 52h94M28 86h94M28 120h94" stroke="#c9a227" strokeWidth="5" strokeLinecap="round" />
            <circle cx="76" cy="248" r="9" fill="#c9a227" />
          </svg>
        </div>
      </div>
    </section>
  );
}
