import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../state/AuthContext";
import { HomePage } from "./HomePage";

const mocks = vi.hoisted(() => ({
  getDeals: vi.fn(),
  getAirports: vi.fn()
}));

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    getDeals: mocks.getDeals,
    getAirports: mocks.getAirports
  };
});

describe("HomePage", () => {
  it("hides deals section and logs when deals endpoint fails", async () => {
    mocks.getDeals.mockRejectedValueOnce(new Error("down"));
    mocks.getAirports.mockResolvedValue({ airports: [] });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    render(
      <MemoryRouter>
        <AuthProvider>
          <HomePage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith("Deals section hidden because live deals are unavailable.");
    });
    expect(screen.queryByText("Deals from Singapore")).not.toBeInTheDocument();

    warnSpy.mockRestore();
  });
});
