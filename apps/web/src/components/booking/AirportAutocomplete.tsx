import { useEffect, useMemo, useRef, useState } from "react";
import { getAirports } from "../../api/endpoints";
import type { Airport } from "../../api/types";
import styles from "./AirportAutocomplete.module.css";

let airportsCachePromise: Promise<Airport[]> | null = null;
const iataCodePattern = /^[A-Z]{3}$/;

function loadAirports(): Promise<Airport[]> {
  if (!airportsCachePromise) {
    airportsCachePromise = getAirports()
      .then((response) => response.airports)
      .catch(() => {
        airportsCachePromise = null;
        return [];
      });
  }
  return airportsCachePromise;
}

function formatAirportLabel(airport: Airport): string {
  return `${airport.code} · ${airport.city} — ${airport.name}`;
}

export function AirportAutocomplete({
  label,
  value,
  onSelect,
  required = false
}: {
  label: string;
  value: string;
  onSelect: (code: string) => void;
  required?: boolean;
}) {
  const [airports, setAirports] = useState<Airport[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = `${label.toLowerCase().replace(/\s+/g, "-")}-airport-listbox`;
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const fetchAirports = () => {
    void loadAirports().then((rows) => setAirports(rows));
  };

  useEffect(() => {
    fetchAirports();
  }, []);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return airports.slice(0, 10);
    }
    return airports
      .filter((airport) => {
        return (
          airport.code.toLowerCase().includes(q) ||
          airport.city.toLowerCase().includes(q) ||
          airport.name.toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [airports, query]);

  const selectAirport = (airport: Airport) => {
    onSelect(airport.code);
    setQuery(airport.code);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <label className={styles.label}>
        {label}
        <input
          required={required}
          className={styles.input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
          value={query}
          onFocus={() => {
            setOpen(true);
            if (airports.length === 0) {
              fetchAirports();
            }
          }}
          onChange={(event) => {
            const next = event.target.value.toUpperCase();
            setQuery(next);
            setOpen(true);
            setActiveIndex(-1);
            if (iataCodePattern.test(next.trim())) {
              onSelect(next.trim());
            }
          }}
          onBlur={() => {
            window.setTimeout(() => {
              const normalized = query.trim().toUpperCase();
              const exact = airports.find((airport) => airport.code === normalized);
              if (exact) {
                onSelect(exact.code);
                setQuery(exact.code);
              } else if (iataCodePattern.test(normalized)) {
                onSelect(normalized);
                setQuery(normalized);
              } else if (value) {
                setQuery(value);
              }
              setOpen(false);
              setActiveIndex(-1);
            }, 120);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((prev) => (results.length ? Math.min(results.length - 1, prev + 1) : -1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((prev) => Math.max(-1, prev - 1));
            } else if (event.key === "Enter") {
              if (open && activeIndex >= 0 && results[activeIndex]) {
                event.preventDefault();
                selectAirport(results[activeIndex]);
              } else if (open && results[0]) {
                event.preventDefault();
                selectAirport(results[0]);
              } else {
                const normalized = query.trim().toUpperCase();
                if (iataCodePattern.test(normalized)) {
                  event.preventDefault();
                  onSelect(normalized);
                  setQuery(normalized);
                  setOpen(false);
                  setActiveIndex(-1);
                }
              }
            } else if (event.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder="City or airport"
        />
      </label>
      {open ? (
        <ul className={styles.listbox} id={listboxId} role="listbox">
          {results.length === 0 ? <li className={styles.empty}>No airports found</li> : null}
          {results.map((airport, index) => (
            <li
              id={`${listboxId}-${index}`}
              key={airport.code}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? styles.optionActive : styles.option}
              onMouseDown={(event) => {
                event.preventDefault();
                selectAirport(airport);
              }}
            >
              {formatAirportLabel(airport)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
