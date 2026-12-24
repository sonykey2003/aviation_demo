import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { BookTripForm } from "./BookTripForm";

vi.mock("./AirportAutocomplete", () => ({
  AirportAutocomplete: ({
    label,
    value,
    onSelect,
    required
  }: {
    label: string;
    value: string;
    onSelect: (code: string) => void;
    required?: boolean;
  }) => (
    <label>
      {label}
      <input
        aria-label={label}
        required={required}
        value={value}
        onChange={(event) => onSelect(event.target.value.toUpperCase())}
      />
    </label>
  )
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

describe("BookTripForm", () => {
  it("validates and navigates to search URL", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <BookTripForm />
                <LocationProbe />
              </>
            }
          />
          <Route path="/booking/search" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.submit(screen.getByLabelText("book-trip-form"));
    expect(screen.getByText("Destination is required")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("To"), { target: { value: "SIN" } });
    fireEvent.submit(screen.getByLabelText("book-trip-form"));
    expect(screen.getByText("Destination must be different from origin")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("To"), { target: { value: "LHR" } });
    fireEvent.change(screen.getByLabelText("Depart"), { target: { value: "2026-12-30" } });
    fireEvent.change(screen.getByLabelText("Return", { selector: 'input[type="date"]' }), {
      target: { value: "2026-12-29" }
    });
    fireEvent.submit(screen.getByLabelText("book-trip-form"));
    expect(screen.getByText("Return date must be on or after departure")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Return", { selector: 'input[type="date"]' }), {
      target: { value: "2026-12-31" }
    });
    fireEvent.submit(screen.getByLabelText("book-trip-form"));
    expect(screen.getByTestId("location").textContent).toContain("/booking/search?");
    expect(screen.getByTestId("location").textContent).toContain("from=SIN");
    expect(screen.getByTestId("location").textContent).toContain("to=LHR");
  });
});
