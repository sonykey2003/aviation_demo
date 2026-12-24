import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { DestinationsPage } from "./StaticPages";

const getAirports = vi.fn();

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    getAirports: (...args: unknown[]) => getAirports(...args)
  };
});

describe("DestinationsPage", () => {
  it("omits the hub airport to avoid SIN-to-SIN dead-end links", async () => {
    getAirports.mockResolvedValue({
      airports: [
        { code: "SIN", name: "Changi", city: "Singapore", country: "Singapore", region: "Asia", utcOffset: "+08:00", isHub: true },
        { code: "LHR", name: "Heathrow", city: "London", country: "United Kingdom", region: "Europe", utcOffset: "+00:00", isHub: false }
      ]
    });

    render(
      <MemoryRouter>
        <DestinationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("London")).toBeInTheDocument();
    });
    const links = screen.getAllByRole("link");
    expect(links.some((link) => (link as HTMLAnchorElement).href.includes("to=SIN"))).toBe(false);
    expect(links.some((link) => (link as HTMLAnchorElement).href.includes("to=LHR"))).toBe(true);
  });
});
