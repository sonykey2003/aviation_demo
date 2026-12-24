export const brand = {
  airlineName: "Straits Air",
  shortName: "Straits",
  airlineCode: "SX",
  wordmark: "STRAITS AIR",
  tagline: "Gracious skies from the heart of Asia",
  loyaltyName: "StraitsMiles",
  loyaltyUnit: "miles",
  assistantName: "Ask Straits",
  hubAirport: "SIN",
  hubCity: "Singapore",
  currency: "SGD",
  locale: "en-SG",
  countryLabel: "Singapore – English",
  colors: {
    primary: "#0B1F4B",
    primaryDark: "#071537",
    primaryAlt: "#00266B",
    primarySoft: "#E8EDF7",
    accent: "#C9A227",
    accentBright: "#F2B21B",
    surface: "#FFFFFF",
    surfaceWarm: "#F7F5F0",
    surfaceMuted: "#EFECE6",
    text: "#1A1A1A",
    textMuted: "#5B6170",
    border: "#DCD8CF",
    success: "#1E7B4F",
    warning: "#B7791F",
    danger: "#B42318",
    info: "#1D4ED8"
  },
  tiers: [
    { id: "explorer", name: "Explorer", color: "#2E6BC6", threshold: 0 },
    { id: "voyager", name: "Voyager", color: "#8E9AAB", threshold: 25000 },
    { id: "navigator", name: "Navigator", color: "#C9A227", threshold: 50000 },
    { id: "meridian", name: "Meridian", color: "#1C1C1C", threshold: 100000 }
  ],
  promos: [
    "Year-end escapes from SGD 188",
    "Earn double StraitsMiles on Business this season",
    "New: non-stop to Auckland three times weekly"
  ],
  legal: {
    copyright:
      "© 2026 Straits Air — a fictional airline for demonstration. Not affiliated with any real airline."
  }
} as const;
