import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Member } from "../api/types";
import { AuthProvider } from "../state/AuthContext";
import { DashboardPage } from "./DashboardPage";

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  trips: vi.fn(),
  activity: vi.fn(),
  redeem: vi.fn()
}));

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    me: mocks.me,
    trips: mocks.trips,
    activity: mocks.activity,
    redeem: mocks.redeem
  };
});

const memberFixture: Member = {
  memberId: "SM10000001",
  title: "MR",
  firstName: "Alex",
  lastName: "Tan",
  email: "alex@example.com",
  tier: "voyager",
  tierName: "Voyager",
  milesBalance: 52340,
  tierMiles: 27000,
  nextTier: "navigator",
  tierMilesToNext: 23000,
  memberSince: "2020-01-01"
};

describe("DashboardPage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem("straits.token", "token");
    sessionStorage.setItem("straits.member", JSON.stringify(memberFixture));
    vi.clearAllMocks();
    mocks.me.mockResolvedValue(memberFixture);
    mocks.trips.mockResolvedValue({ trips: [] });
    mocks.activity.mockResolvedValue({ activity: [] });
    mocks.redeem.mockResolvedValue({});
  });

  it("can transition from logged-in to logged-out view without hook-order crashes", async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <DashboardPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText("Welcome back, Alex")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(screen.getByText("Please log in to view your StraitsMiles dashboard.")).toBeInTheDocument();
  });

  it("shows a redeem shortcut prefilled for redeem search and readable next-tier label", async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <DashboardPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/tier miles to Navigator/i)).toBeInTheDocument();
    const redeemLink = screen.getByRole("link", { name: "Redeem flights" });
    expect(redeemLink).toHaveAttribute("href", expect.stringContaining("redeem=true"));
    expect(redeemLink).toHaveAttribute("href", expect.stringContaining("from=SIN"));
  });
});
