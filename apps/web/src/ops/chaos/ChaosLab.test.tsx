import { fireEvent, render, screen, within } from "@testing-library/react";
import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import { chaosStateFixture, errorEventsFixture, statusFixture, terminationsFixture } from "../../__fixtures__/chaosStateFixture";
import { setChaosPin } from "../../lib/storage";
import { ChaosLabPage } from "./ChaosLabPage";

const mocks = vi.hoisted(() => ({
  getChaosState: vi.fn(),
  updateScenario: vi.fn(),
  resetChaos: vi.fn(),
  applyPreset: vi.fn(),
  getChaosStatus: vi.fn(),
  getChaosErrors: vi.fn(),
  verifyChaosPin: vi.fn(),
  updateMonkey: vi.fn(),
  unleashMonkey: vi.fn(),
  getMonkeyTerminations: vi.fn(),
  getMonkeyCandidates: vi.fn()
}));

vi.mock("./chaosApi", () => mocks);

describe("ChaosLabPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setChaosPin("246810");
    mocks.getChaosState.mockResolvedValue(chaosStateFixture);
    mocks.updateScenario.mockResolvedValue({});
    mocks.resetChaos.mockResolvedValue(chaosStateFixture);
    mocks.applyPreset.mockResolvedValue(chaosStateFixture);
    mocks.getChaosStatus.mockResolvedValue(statusFixture);
    mocks.getChaosErrors.mockResolvedValue(errorEventsFixture);
    mocks.verifyChaosPin.mockResolvedValue(undefined);
    mocks.updateMonkey.mockResolvedValue({});
    mocks.unleashMonkey.mockResolvedValue(terminationsFixture.terminations[0]);
    mocks.getMonkeyTerminations.mockResolvedValue(terminationsFixture);
    mocks.getMonkeyCandidates.mockResolvedValue({
      mode: "simulated",
      targets: [{ namespace: "core", service: "loyalty-svc", pods: [{ name: "loyalty-svc-sim", phase: "Running", startedAt: null, restarts: 0 }] }]
    });
  });

  it("renders 8 groups and 14 scenario toggles", async () => {
    render(<ChaosLabPage />);
    expect(await screen.findByText("Slow SQL · booking-svc")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox", { name: /toggle-/i })).toHaveLength(14);
  });

  it("toggle sends current params and apply enum keeps numeric type", async () => {
    render(<ChaosLabPage />);
    const slowToggle = await screen.findByLabelText("toggle-booking-slow-sql");
    fireEvent.click(slowToggle);
    expect(mocks.updateScenario).toHaveBeenCalledWith(
      "booking-slow-sql",
      expect.objectContaining({
        enabled: true,
        params: expect.objectContaining({ delayMs: 2500, probability: 0.5 })
      })
    );

    const gatewayCard = screen.getByText("Gateway latency and 5xx injection").closest("article") as HTMLElement;
    fireEvent.click(within(gatewayCard).getByRole("button", { name: "500" }));
    fireEvent.click(within(gatewayCard).getByRole("button", { name: "Apply" }));

    expect(mocks.updateScenario).toHaveBeenCalledWith(
      "gateway-latency-errors",
      expect.objectContaining({
        params: expect.objectContaining({ statusCode: 500 })
      })
    );
    expect(typeof mocks.updateScenario.mock.calls.at(-1)?.[1]?.params?.statusCode).toBe("number");
  });

  it("shows pin gate again when mutation returns 403", async () => {
    mocks.updateScenario.mockRejectedValueOnce(
      new ApiError({
        status: 403,
        code: "CHAOS_PIN_INVALID",
        message: "Invalid pin",
        traceId: "abc",
        service: "chaos-control",
        chaos: null
      })
    );
    render(<ChaosLabPage />);
    fireEvent.click(await screen.findByLabelText("toggle-booking-slow-sql"));
    expect(await screen.findByText("Unlock Chaos Lab")).toBeInTheDocument();
    expect(screen.getByText("PIN expired — unlock again.")).toBeInTheDocument();
  });

  it("presets menu applies selected preset", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ChaosLabPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Presets ▾" }));
    const p4 = screen.getByText("P.4 APM — slow SQL, gateway latency, Kafka lag").closest("article") as HTMLElement;
    fireEvent.click(within(p4).getByRole("button", { name: "Apply" }));
    expect(mocks.applyPreset).toHaveBeenCalledWith("p4-apm");
    confirmSpy.mockRestore();
  });

  it("validates monkey min <= mean", async () => {
    render(<ChaosLabPage />);
    const meanInput = (await screen.findByLabelText("Mean time between kills (minutes)")) as HTMLInputElement;
    const minInput = screen.getByLabelText("Minimum time between kills (minutes)") as HTMLInputElement;
    fireEvent.change(meanInput, { target: { value: "2" } });
    fireEvent.change(minInput, { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Minimum time cannot exceed mean time.")).toBeInTheDocument();
  });

  it("unleash now posts random payload with dry-run", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ChaosLabPage />);
    const dryRun = (await screen.findByLabelText("Dry-run")) as HTMLInputElement;
    if (dryRun.checked) {
      fireEvent.click(dryRun);
    }
    fireEvent.click(dryRun);
    fireEvent.click(screen.getByRole("button", { name: "Kill a random pod now" }));
    await waitFor(() => {
      expect(mocks.unleashMonkey).toHaveBeenCalledWith({ service: null, namespace: null, dryRun: true });
    });
    confirmSpy.mockRestore();
  });

  it("defaults unleash dry-run from leashed when unlocked from storage and sends null until touched", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ChaosLabPage />);
    const dryRun = (await screen.findByLabelText("Dry-run")) as HTMLInputElement;
    expect(dryRun.checked).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Kill a random pod now" }));
    expect(mocks.unleashMonkey).toHaveBeenCalledWith({ service: null, namespace: null, dryRun: null });
    confirmSpy.mockRestore();
  });
});
