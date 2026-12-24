import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

describe("AirportAutocomplete", () => {
  it("supports keyboard selection from listbox", async () => {
    vi.resetModules();
    const getAirports = vi.fn().mockResolvedValue({
      airports: [
        { code: "SIN", name: "Changi", city: "Singapore", country: "Singapore", region: "Asia", utcOffset: "+08:00", isHub: true },
        { code: "LHR", name: "London Heathrow", city: "London", country: "United Kingdom", region: "Europe", utcOffset: "+00:00", isHub: false }
      ]
    });

    vi.doMock("../../api/endpoints", async () => {
      const actual = await vi.importActual<typeof import("../../api/endpoints")>("../../api/endpoints");
      return {
        ...actual,
        getAirports: (...args: unknown[]) => getAirports(...args)
      };
    });

    const { AirportAutocomplete } = await import("./AirportAutocomplete");

    function Harness() {
      const [code, setCode] = useState("SIN");
      return (
        <>
          <AirportAutocomplete label="To" value={code} onSelect={setCode} />
          <div data-testid="selected">{code}</div>
        </>
      );
    }

    render(<Harness />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "LON" } });

    await waitFor(() => {
      expect(screen.getByText(/LHR · London/)).toBeInTheDocument();
    });

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByTestId("selected").textContent).toBe("LHR");
  });

  it("retries airport load after a failure and accepts typed IATA codes", async () => {
    vi.resetModules();
    const getAirports = vi
      .fn()
      .mockRejectedValueOnce(new Error("temporarily unavailable"))
      .mockResolvedValue({
        airports: [{ code: "LHR", name: "London Heathrow", city: "London", country: "United Kingdom", region: "Europe", utcOffset: "+00:00", isHub: false }]
      });

    vi.doMock("../../api/endpoints", async () => {
      const actual = await vi.importActual<typeof import("../../api/endpoints")>("../../api/endpoints");
      return {
        ...actual,
        getAirports: (...args: unknown[]) => getAirports(...args)
      };
    });

    const { AirportAutocomplete } = await import("./AirportAutocomplete");

    function Harness() {
      const [code, setCode] = useState("SIN");
      return (
        <>
          <AirportAutocomplete label="To" value={code} onSelect={setCode} />
          <div data-testid="selected">{code}</div>
        </>
      );
    }

    render(<Harness />);
    const input = screen.getByRole("combobox");

    fireEvent.focus(input);
    await waitFor(() => {
      expect(getAirports).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(input, { target: { value: "lhr" } });
    fireEvent.blur(input);
    await waitFor(() => {
      expect(screen.getByTestId("selected").textContent).toBe("LHR");
    });

    fireEvent.focus(input);
    await waitFor(() => {
      expect(getAirports).toHaveBeenCalledTimes(2);
    });
  });
});
