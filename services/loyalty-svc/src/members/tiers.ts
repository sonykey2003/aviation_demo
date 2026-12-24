export type TierId = "explorer" | "voyager" | "navigator" | "meridian";

type Tier = {
  id: TierId;
  name: string;
  threshold: number;
};

export const TIERS: Tier[] = [
  { id: "explorer", name: "Explorer", threshold: 0 },
  { id: "voyager", name: "Voyager", threshold: 25000 },
  { id: "navigator", name: "Navigator", threshold: 50000 },
  { id: "meridian", name: "Meridian", threshold: 100000 }
];

export function tierById(id: string): Tier {
  return TIERS.find((item) => item.id === id) ?? TIERS[0];
}

export function nextTier(current: string): Tier | null {
  const index = TIERS.findIndex((tier) => tier.id === current);
  if (index < 0 || index === TIERS.length - 1) {
    return null;
  }
  return TIERS[index + 1];
}

export function toTierSummary(tierId: string, tierMiles: number): {
  tierName: string;
  nextTier: TierId | null;
  tierMilesToNext: number | null;
} {
  const current = tierById(tierId);
  const next = nextTier(current.id);
  return {
    tierName: current.name,
    nextTier: next?.id ?? null,
    tierMilesToNext: next ? Math.max(next.threshold - tierMiles, 0) : null
  };
}
