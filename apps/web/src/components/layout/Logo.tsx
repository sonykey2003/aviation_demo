import { brand } from "../../brand";

export function Logo() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <svg width="34" height="34" viewBox="0 0 128 128" aria-hidden>
        <rect width="128" height="128" rx="20" fill="#0B1F4B" />
        <path
          d="M22 76c18-21 37-30 58-30 9 0 18 2 26 6-14 3-28 9-41 19-9 7-17 16-23 27l-20-22z"
          fill="#C9A227"
        />
        <path
          d="M28 90c22-13 44-16 67-8-16 2-31 9-45 19H31c-2-4-3-7-3-11z"
          fill="#F2B21B"
        />
      </svg>
      <strong style={{ fontFamily: "var(--font-display)", letterSpacing: ".18em", color: "var(--color-primary)" }}>
        {brand.wordmark}
      </strong>
    </span>
  );
}
