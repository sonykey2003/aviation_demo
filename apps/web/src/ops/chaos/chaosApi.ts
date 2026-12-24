import { getChaosPin } from "../../lib/storage";
import { apiFetch } from "../../api/client";
import type {
  ChaosState,
  ErrorEvent,
  MonkeyCandidatesResponse,
  MonkeyConfig,
  MonkeyRuntime,
  StatusReport,
  TerminationRecord
} from "../../api/types";

function mutationHeaders(): Record<string, string> {
  const pin = getChaosPin();
  return {
    ...(pin ? { "X-Chaos-Pin": pin } : {}),
    "X-Chaos-Actor": "chaos-lab"
  };
}

export function getChaosState(): Promise<ChaosState> {
  return apiFetch("/chaos/state");
}

export function updateScenario(
  scenarioId: string,
  payload: { enabled?: boolean; params?: Record<string, unknown> }
): Promise<unknown> {
  return apiFetch(`/chaos/scenarios/${scenarioId}`, {
    method: "PUT",
    body: payload,
    headers: mutationHeaders()
  });
}

export function resetChaos(): Promise<ChaosState> {
  return apiFetch("/chaos/reset", {
    method: "POST",
    body: {},
    headers: mutationHeaders()
  });
}

export function applyPreset(presetId: string): Promise<ChaosState> {
  return apiFetch(`/chaos/presets/${presetId}/apply`, {
    method: "POST",
    body: {},
    headers: mutationHeaders()
  });
}

export function getChaosStatus(): Promise<StatusReport> {
  return apiFetch("/chaos/status");
}

export function getChaosErrors(limit = 50): Promise<{ errors: ErrorEvent[] }> {
  return apiFetch(`/chaos/errors?limit=${limit}`);
}

export function verifyChaosPin(pin: string): Promise<void> {
  return apiFetch("/chaos/auth/verify", {
    method: "POST",
    body: { pin }
  });
}

export function getMonkey(): Promise<{ config: MonkeyConfig; runtime: MonkeyRuntime }> {
  return apiFetch("/chaos/monkey");
}

export function updateMonkey(config: MonkeyConfig): Promise<{ config: MonkeyConfig; runtime: MonkeyRuntime }> {
  return apiFetch("/chaos/monkey", {
    method: "PUT",
    body: config,
    headers: mutationHeaders()
  });
}

export function getMonkeyCandidates(): Promise<MonkeyCandidatesResponse> {
  return apiFetch("/chaos/monkey/candidates");
}

export function unleashMonkey(payload: {
  service: string | null;
  namespace: string | null;
  dryRun: boolean | null;
}): Promise<TerminationRecord> {
  return apiFetch("/chaos/monkey/unleash", {
    method: "POST",
    body: payload,
    headers: mutationHeaders()
  });
}

export function getMonkeyTerminations(limit = 50): Promise<{ terminations: TerminationRecord[] }> {
  return apiFetch(`/chaos/monkey/terminations?limit=${limit}`);
}
