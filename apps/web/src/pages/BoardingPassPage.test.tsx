import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoardingPassPage } from "./BoardingPassPage";

const pending = { pnr: "K7Q2XZ", status: "PENDING", boardingPasses: [] };
const ready = {
  pnr: "K7Q2XZ",
  status: "READY",
  boardingPasses: [
    {
      passengerId: "P1",
      passengerName: "TAN/MEI LING MS",
      flightNo: "SX318",
      origin: "SIN",
      destination: "LHR",
      departure: "2026-12-28T23:35:00+08:00",
      boardingTime: "2026-12-28T22:55:00+08:00",
      gate: "B6",
      terminal: "3",
      seat: "32A",
      cabin: "economy",
      zone: "3",
      sequence: "042",
      barcodeData: "K7Q2XZ",
      issuedAt: "2026-12-24T01:02:09.000Z",
      issuedBy: "boarding-pass-lambda"
    }
  ]
};

const boardingPasses = vi.fn();

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>("../api/endpoints");
  return {
    ...actual,
    boardingPasses: (...args: unknown[]) => boardingPasses(...args)
  };
});

describe("BoardingPassPage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    boardingPasses.mockReset();
    boardingPasses.mockResolvedValueOnce(pending).mockResolvedValueOnce(ready).mockResolvedValue(ready);
  });

  it("polls until ready and advances progress", async () => {
    render(
      <MemoryRouter initialEntries={["/checkin/K7Q2XZ/boarding-pass?sessionId=cs_1"]}>
        <Routes>
          <Route path="/checkin/:pnr/boarding-pass" element={<BoardingPassPage />} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Notification queued/)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });
    expect(screen.getByText("TAN/MEI LING MS")).toBeInTheDocument();
    expect(screen.getByText(/Boarding pass issued \(Lambda\) ✓/)).toBeInTheDocument();
  });
});
