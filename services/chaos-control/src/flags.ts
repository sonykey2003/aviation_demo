import { SCENARIOS } from "./catalog";
import { PersistedState } from "./types";

const serviceToFlagKeys: Record<string, string[]> = {
  gateway: ["latencyErrors"],
  "booking-svc": ["slowSql", "badDeploy"],
  "loyalty-svc": ["memoryLeak", "crashLoop"],
  "checkin-svc": ["poisonMessage"],
  "notify-worker": ["consumerLag"],
  "boarding-pass-lambda": ["throttle", "coldStart"],
  "assistant-svc": ["llmTimeout", "llmRetryLoop", "llmTokenSpike"],
  "legacy-fares": ["cpuSpike", "errors"]
};

function nowIso(): string {
  return new Date().toISOString();
}

export function projectFlags(state: PersistedState, service: string): Record<string, unknown> {
  const keys = serviceToFlagKeys[service] ?? [];
  const faults: Record<string, unknown> = {};

  for (const scenario of SCENARIOS) {
    if (!scenario.targetServices.includes(service)) {
      continue;
    }
    const persisted = state.scenarios[scenario.id];
    faults[scenario.flagKey] = {
      enabled: persisted?.enabled ?? false,
      scenario: scenario.id,
      params: persisted?.values ?? Object.fromEntries(scenario.params.map((param) => [param.name, param.default])),
      activeSince: persisted?.activeSince ?? null
    };
  }

  for (const key of keys) {
    if (faults[key]) {
      continue;
    }
    const scenario = SCENARIOS.find((item) => item.flagKey === key);
    if (!scenario) {
      continue;
    }
    faults[key] = {
      enabled: false,
      scenario: scenario.id,
      params: Object.fromEntries(scenario.params.map((param) => [param.name, param.default])),
      activeSince: null
    };
  }

  return {
    service,
    revision: state.revision,
    generatedAt: nowIso(),
    faults
  };
}

export function versionOverride(state: PersistedState, service: string): string {
  if (service !== "booking-svc") {
    return "";
  }
  const badDeploy = state.scenarios["booking-bad-deploy"];
  if (!badDeploy?.enabled) {
    return "";
  }
  const version = badDeploy.values.version;
  return typeof version === "string" ? version : "";
}

export function expectedFaultIdsForService(state: PersistedState, service: string): string[] {
  return SCENARIOS.filter((scenario) => scenario.targetServices.includes(service))
    .map((scenario) => ({
      id: scenario.id,
      enabled: state.scenarios[scenario.id]?.enabled
    }))
    .filter((entry) => Boolean(entry.enabled))
    .map((entry) => entry.id);
}
