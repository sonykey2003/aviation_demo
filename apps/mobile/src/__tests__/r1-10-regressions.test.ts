import { clampReturnDate } from "../screens/home/HomeScreen";
import { buildPassengerTemplate } from "../screens/home/PassengerScreen";
import { buildRedeemPassengerDrafts } from "../screens/miles/RedeemScreen";
import type { Member } from "../api/types";

describe("R1-10 regressions", () => {
  const member: Member = {
    memberId: "SM10000001",
    title: "MRS",
    firstName: "Aisha",
    lastName: "Rahman",
    email: "aisha@example.com",
    tier: "voyager",
    tierName: "Voyager",
    milesBalance: 12000,
    tierMiles: 4200,
    nextTier: "navigator",
    tierMilesToNext: 800,
    memberSince: "2020-01-01",
  };

  it("pre-fills lead passenger with the logged-in member", () => {
    const [lead] = buildPassengerTemplate({ adults: 1, children: 0, infants: 0 }, member);
    expect(lead.firstName).toBe("Aisha");
    expect(lead.lastName).toBe("Rahman");
    expect(lead.memberId).toBe("SM10000001");
  });

  it("clamps return date when departure moves later", () => {
    expect(clampReturnDate("2026-12-30", "2026-12-29")).toBe("2026-12-30");
    expect(clampReturnDate("2026-12-30", "2026-12-31")).toBe("2026-12-31");
  });

  it("does not clone the logged-in member into extra travelers", () => {
    const passengers = buildRedeemPassengerDrafts(2, 1, member);
    expect(passengers[0]).toMatchObject({
      type: "adult",
      firstName: "Aisha",
      lastName: "Rahman",
      memberId: "SM10000001",
    });
    expect(passengers[1]).toMatchObject({
      type: "adult",
      firstName: "",
      lastName: "",
      memberId: null,
    });
    expect(passengers[2]).toMatchObject({
      type: "child",
      firstName: "",
      lastName: "",
      memberId: null,
    });
  });
});
