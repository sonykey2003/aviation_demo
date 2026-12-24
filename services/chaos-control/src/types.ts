export type ParamSpec = {
  name: string;
  label: string;
  type: "int" | "float" | "enum" | "enum[]" | "string";
  min?: number;
  max?: number;
  step?: number;
  options?: Array<string | number>;
  pattern?: string;
  unit?: string;
  default: unknown;
  help?: string;
};

export type ScenarioDefinition = {
  id: string;
  group: string;
  title: string;
  description: string;
  targetServices: string[];
  flagKey: string;
  runtimeNote?: string;
  params: ParamSpec[];
  lookFor: string[];
  expectedAlert: string;
};

export type ScenarioState = {
  id: string;
  group: string;
  title: string;
  description: string;
  targetServices: string[];
  flagKey: string;
  runtimeNote?: string;
  params: ParamSpec[];
  lookFor: string[];
  expectedAlert: string;
  enabled: boolean;
  values: Record<string, unknown>;
  activeSince: string | null;
  updatedAt: string;
  updatedBy: string;
};

export type Preset = {
  id: string;
  name: string;
  persona: "P.3" | "P.4" | "P.5" | "P.6";
  description: string;
  scenarios: Array<{ id: string; params: Record<string, unknown> }>;
};

export type MonkeyConfig = {
  enabled: boolean;
  leashed: boolean;
  schedule: {
    startHour: number;
    endHour: number;
    timezone: string;
    weekdaysOnly: boolean;
  };
  meanTimeBetweenKillsMinutes: number;
  minTimeBetweenKillsMinutes: number;
  grouping: "app" | "stack" | "cluster";
  targetNamespaces: string[];
  exceptions: string[];
};

export type MonkeyRuntime = {
  terminationMode: "k8s-delete" | "docker-kill" | "simulated";
  inSchedule: boolean;
  lastKillAt: string | null;
  nextEligibleAt: string | null;
  tickSeconds: number;
};

export type TerminationRecord = {
  id: string;
  time: string;
  trigger: "schedule" | "manual";
  grouping: "app" | "stack" | "cluster";
  namespace: string;
  service: string;
  pod: string;
  mode: "k8s-delete" | "docker-kill" | "simulated" | "dry-run";
  result: "terminated" | "would-terminate" | "simulated" | "failed" | "skipped";
  reason: string;
  traceId: string | null;
};

export type ErrorEvent = {
  id: string;
  time: string;
  method: string;
  path: string;
  route: string | null;
  status: number;
  traceId: string | null;
  service: string;
  latencyMs: number | null;
  chaosScenario: string | null;
  source: "gateway";
};

export type PersistedState = {
  revision: number;
  updatedAt: string;
  scenarios: Record<
    string,
    {
      enabled: boolean;
      values: Record<string, unknown>;
      activeSince: string | null;
      updatedAt: string;
      updatedBy: string;
    }
  >;
  monkey: {
    config: MonkeyConfig;
    lastKillAt: string | null;
  };
  terminations: TerminationRecord[];
};

export type FlagProjection = {
  enabled: boolean;
  scenario: string;
  params: Record<string, unknown>;
  activeSince: string | null;
};
