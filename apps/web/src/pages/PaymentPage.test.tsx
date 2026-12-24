import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../state/AuthContext";
import { BookingDraftProvider, useBookingDraft } from "../state/BookingDraftContext";
import { PaymentPage } from "./PaymentPage";

const mocks = vi.hoisted(() => ({
  createBooking: vi.fn(),
  redeem: vi.fn(),
  me: vi.fn()
}));

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    createBooking: mocks.createBooking,
    redeem: mocks.redeem,
    me: mocks.me
  };
});

function seedBookingDraft() {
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
      passengers: [{ type: "adult", title: "MR", firstName: "Alex", lastName: "Tan", dateOfBirth: "1990-01-01", memberId: "" }],
      contact: { email: "alex@example.com", phone: "+65 90000000" }
    })
  );
}

function ClearDraftControl() {
  const draft = useBookingDraft();
  return (
    <button type="button" onClick={draft.clear}>
      Clear draft
    </button>
  );
}

describe("PaymentPage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    seedBookingDraft();
    mocks.createBooking.mockResolvedValue({ pnr: "K7Q2XZ" });
  });

  it("can re-render safely when the booking draft is cleared in-place", () => {
    render(
      <MemoryRouter initialEntries={["/booking/payment"]}>
        <AuthProvider>
          <BookingDraftProvider>
            <PaymentPage />
            <ClearDraftControl />
          </BookingDraftProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear draft" }));
    expect(screen.getByText("No booking in progress. Start with a flight search.")).toBeInTheDocument();
  });

  it("clears saved booking draft after a successful card booking", async () => {
    render(
      <MemoryRouter initialEntries={["/booking/payment"]}>
        <AuthProvider>
          <BookingDraftProvider>
            <Routes>
              <Route path="/booking/payment" element={<PaymentPage />} />
              <Route path="/booking/confirmation/:pnr" element={<div data-testid="done">done</div>} />
            </Routes>
          </BookingDraftProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Cardholder name"), { target: { value: "Alex Tan" } });
    fireEvent.click(screen.getByRole("button", { name: "Pay and confirm" }));

    await screen.findByTestId("done");
    await waitFor(() => {
      const saved = JSON.parse(sessionStorage.getItem("straits.bookingDraft") ?? "{}") as {
        search: unknown;
        outbound: unknown;
        inbound: unknown;
        passengers: unknown[];
      };
      expect(saved.search).toBeNull();
      expect(saved.outbound).toBeNull();
      expect(saved.inbound).toBeNull();
      expect(saved.passengers).toEqual([]);
    });
  });
});
