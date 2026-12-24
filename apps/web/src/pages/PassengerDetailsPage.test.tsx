import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../state/AuthContext";
import { BookingDraftProvider } from "../state/BookingDraftContext";
import { PassengerDetailsPage } from "./PassengerDetailsPage";

describe("PassengerDetailsPage", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("rebuilds passenger slots when saved passenger type mix does not match the new search", () => {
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
          adults: 2,
          children: 0,
          infants: 0,
          redeem: false
        },
        outbound: {
          flightNo: "SX318",
          date: "2026-12-28",
          fareFamily: "lite",
          price: 600,
          milesRequired: null
        },
        inbound: null,
        passengers: [
          { type: "adult", title: "MR", firstName: "Alex", lastName: "Tan", dateOfBirth: "1990-01-01", memberId: "" },
          { type: "infant", title: "MSTR", firstName: "Jamie", lastName: "Tan", dateOfBirth: "2025-01-01", memberId: "" }
        ],
        contact: { email: "", phone: "+65 " }
      })
    );

    render(
      <MemoryRouter initialEntries={["/booking/passengers"]}>
        <AuthProvider>
          <BookingDraftProvider>
            <PassengerDetailsPage />
          </BookingDraftProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("Passenger 1 (adult)")).toBeInTheDocument();
    expect(screen.getByText("Passenger 2 (adult)")).toBeInTheDocument();
  });
});
