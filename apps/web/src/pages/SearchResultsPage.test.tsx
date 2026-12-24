import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flightSearchFixture } from "../__fixtures__/flightSearchFixture";
import { AuthProvider } from "../state/AuthContext";
import { BookingDraftProvider } from "../state/BookingDraftContext";
import { SearchResultsPage } from "./SearchResultsPage";

const searchFlights = vi.fn();

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    searchFlights: (...args: unknown[]) => searchFlights(...args)
  };
});

describe("SearchResultsPage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    searchFlights.mockReset();
  });

  it("uses date= query, renders fares, and only searches once per URL", async () => {
    searchFlights.mockResolvedValue(flightSearchFixture);
    render(
      <MemoryRouter initialEntries={["/booking/search?from=SIN&to=LHR&depart=2026-12-28&trip=oneway&cabin=economy&adults=1&children=0&infants=0&redeem=false"]}>
        <AuthProvider>
          <BookingDraftProvider>
            <SearchResultsPage />
          </BookingDraftProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText("Economy Lite")).toBeInTheDocument();
    expect(screen.getByText("Economy Value")).toBeInTheDocument();
    const dateCells = screen.getAllByRole("button").filter((button) => /Unavailable|SGD /.test(button.textContent ?? ""));
    expect(dateCells).toHaveLength(7);
    expect(screen.getByText("Unavailable").closest("button")).toBeDisabled();

    await waitFor(() => {
      expect(searchFlights).toHaveBeenCalledTimes(1);
    });
    const request = searchFlights.mock.calls[0][0] as string;
    expect(request).toContain("date=2026-12-28");
    expect(request).not.toContain("depart=");
  });

  it("clears saved passengers when URL passenger counts change", async () => {
    sessionStorage.setItem(
      "straits.bookingDraft",
      JSON.stringify({
        search: {
          trip: "oneway",
          from: "SIN",
          to: "LHR",
          depart: "2026-12-28",
          returnDate: "",
          cabin: "economy",
          adults: 1,
          children: 0,
          infants: 1,
          redeem: false
        },
        outbound: null,
        inbound: null,
        passengers: [
          { type: "adult", title: "MR", firstName: "Alex", lastName: "Tan", dateOfBirth: "1990-01-01", memberId: "" },
          { type: "infant", title: "MSTR", firstName: "Jamie", lastName: "Tan", dateOfBirth: "2025-01-01", memberId: "" }
        ],
        contact: { email: "", phone: "" }
      })
    );
    searchFlights.mockResolvedValue(flightSearchFixture);

    render(
      <MemoryRouter initialEntries={["/booking/search?from=SIN&to=LHR&depart=2026-12-28&trip=oneway&cabin=economy&adults=2&children=0&infants=0&redeem=false"]}>
        <AuthProvider>
          <BookingDraftProvider>
            <SearchResultsPage />
          </BookingDraftProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await screen.findByText("Economy Lite");
    await waitFor(() => {
      const saved = JSON.parse(sessionStorage.getItem("straits.bookingDraft") ?? "{}") as { passengers?: unknown[] };
      expect(saved.passengers).toEqual([]);
    });
  });
});
