import { toTierSummary } from "./tiers";

describe("tiers", () => {
  test("computes next tier and miles remaining", () => {
    expect(toTierSummary("explorer", 4100)).toEqual({
      tierName: "Explorer",
      nextTier: "voyager",
      tierMilesToNext: 20900
    });
    expect(toTierSummary("voyager", 31200)).toEqual({
      tierName: "Voyager",
      nextTier: "navigator",
      tierMilesToNext: 18800
    });
    expect(toTierSummary("navigator", 62000)).toEqual({
      tierName: "Navigator",
      nextTier: "meridian",
      tierMilesToNext: 38000
    });
    expect(toTierSummary("meridian", 148500)).toEqual({
      tierName: "Meridian",
      nextTier: null,
      tierMilesToNext: null
    });
  });
});
