import { createHash } from "node:crypto";
import { ScenarioDefinition, MonkeyConfig, ParamSpec } from "./types";
import { config } from "./config";

type ValidationResult<T> = { ok: true; value: T } | { ok: false; message: string };

function isNumberLike(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validateEnum(options: Array<string | number>, value: unknown): boolean {
  return options.some((option) => option === value);
}

function validateValue(spec: ParamSpec, value: unknown): ValidationResult<unknown> {
  switch (spec.type) {
    case "int":
      if (!Number.isInteger(value)) {
        return { ok: false, message: `${spec.name} must be an integer` };
      }
      if ((spec.min !== undefined && (value as number) < spec.min) || (spec.max !== undefined && (value as number) > spec.max)) {
        return { ok: false, message: `${spec.name} must be between ${spec.min} and ${spec.max}` };
      }
      return { ok: true, value };
    case "float":
      if (!isNumberLike(value)) {
        return { ok: false, message: `${spec.name} must be a number` };
      }
      if ((spec.min !== undefined && value < spec.min) || (spec.max !== undefined && value > spec.max)) {
        return { ok: false, message: `${spec.name} must be between ${spec.min} and ${spec.max}` };
      }
      return { ok: true, value };
    case "enum":
      if (!spec.options || !validateEnum(spec.options, value)) {
        return { ok: false, message: `${spec.name} is not a valid option` };
      }
      return { ok: true, value };
    case "enum[]":
      if (!Array.isArray(value)) {
        return { ok: false, message: `${spec.name} must be an array` };
      }
      if (!spec.options) {
        return { ok: false, message: `${spec.name} has no options` };
      }
      for (const item of value) {
        if (!validateEnum(spec.options, item)) {
          return { ok: false, message: `${spec.name} contains an invalid option` };
        }
      }
      return { ok: true, value };
    case "string":
      if (typeof value !== "string") {
        return { ok: false, message: `${spec.name} must be a string` };
      }
      if (spec.pattern && !new RegExp(spec.pattern).test(value)) {
        return { ok: false, message: `${spec.name} does not match required pattern` };
      }
      return { ok: true, value };
    default:
      return { ok: false, message: `${spec.name} has an unsupported type` };
  }
}

export function defaultsForScenario(scenario: ScenarioDefinition): Record<string, unknown> {
  return Object.fromEntries(scenario.params.map((spec) => [spec.name, spec.default]));
}

export function validateScenarioParams(
  scenario: ScenarioDefinition,
  incoming: Record<string, unknown>,
  currentValues: Record<string, unknown> = {}
): ValidationResult<Record<string, unknown>> {
  const known = new Set(scenario.params.map((spec) => spec.name));
  for (const key of Object.keys(incoming)) {
    if (!known.has(key)) {
      return { ok: false, message: `Unknown parameter: ${key}` };
    }
  }

  const merged: Record<string, unknown> = {
    ...defaultsForScenario(scenario),
    ...currentValues,
    ...incoming
  };
  for (const spec of scenario.params) {
    const result = validateValue(spec, merged[spec.name]);
    if (!result.ok) {
      return result;
    }
    merged[spec.name] = result.value;
  }
  return { ok: true, value: merged };
}

export function validateMonkeyConfig(monkeyConfig: MonkeyConfig): ValidationResult<MonkeyConfig> {
  if (!monkeyConfig || typeof monkeyConfig !== "object") {
    return { ok: false, message: "Monkey config payload is required" };
  }
  if (typeof monkeyConfig.enabled !== "boolean") {
    return { ok: false, message: "enabled must be a boolean" };
  }
  if (typeof monkeyConfig.leashed !== "boolean") {
    return { ok: false, message: "leashed must be a boolean" };
  }
  if (!monkeyConfig.schedule || typeof monkeyConfig.schedule !== "object") {
    return { ok: false, message: "schedule is required" };
  }
  if (typeof monkeyConfig.schedule.weekdaysOnly !== "boolean") {
    return { ok: false, message: "weekdaysOnly must be a boolean" };
  }
  const validTimezones = [
    "Asia/Singapore",
    "UTC",
    "Europe/London",
    "America/New_York",
    "Australia/Sydney"
  ];
  const validNamespaces = ["web", "core", "ai", "data"];
  const allowedNamespaces = new Set(config.k8sAllowedNamespaces);
  const knownServices = new Set([
    "web",
    "gateway",
    "booking-svc",
    "legacy-fares",
    "loyalty-svc",
    "checkin-svc",
    "notify-worker",
    "boarding-pass-lambda",
    "chaos-control",
    "assistant-svc",
    "litellm",
    "mock-llm",
    "mssql",
    "mysql",
    "redpanda",
    "aws-local",
    "otel-agent",
    "otel-gateway",
    "seed",
    "straits-air-web",
    "straits-air-mobile"
  ]);
  if (!Number.isInteger(monkeyConfig.schedule.startHour) || monkeyConfig.schedule.startHour < 0 || monkeyConfig.schedule.startHour > 23) {
    return { ok: false, message: "startHour must be between 0 and 23" };
  }
  if (!Number.isInteger(monkeyConfig.schedule.endHour) || monkeyConfig.schedule.endHour < 1 || monkeyConfig.schedule.endHour > 24) {
    return { ok: false, message: "endHour must be between 1 and 24" };
  }
  if (monkeyConfig.schedule.startHour >= monkeyConfig.schedule.endHour) {
    return { ok: false, message: "startHour must be less than endHour" };
  }
  if (!validTimezones.includes(monkeyConfig.schedule.timezone)) {
    return { ok: false, message: "timezone is invalid" };
  }
  if (!Number.isInteger(monkeyConfig.meanTimeBetweenKillsMinutes) || monkeyConfig.meanTimeBetweenKillsMinutes < 1 || monkeyConfig.meanTimeBetweenKillsMinutes > 120) {
    return { ok: false, message: "meanTimeBetweenKillsMinutes must be between 1 and 120" };
  }
  if (!Number.isInteger(monkeyConfig.minTimeBetweenKillsMinutes) || monkeyConfig.minTimeBetweenKillsMinutes < 0 || monkeyConfig.minTimeBetweenKillsMinutes > 60) {
    return { ok: false, message: "minTimeBetweenKillsMinutes must be between 0 and 60" };
  }
  if (monkeyConfig.minTimeBetweenKillsMinutes > monkeyConfig.meanTimeBetweenKillsMinutes) {
    return { ok: false, message: "minTimeBetweenKillsMinutes must be <= meanTimeBetweenKillsMinutes" };
  }
  if (!["app", "stack", "cluster"].includes(monkeyConfig.grouping)) {
    return { ok: false, message: "grouping is invalid" };
  }
  if (!Array.isArray(monkeyConfig.targetNamespaces) || monkeyConfig.targetNamespaces.length === 0) {
    return { ok: false, message: "targetNamespaces must not be empty" };
  }
  if (monkeyConfig.targetNamespaces.some((item) => !validNamespaces.includes(item))) {
    return { ok: false, message: "targetNamespaces contains an unsupported namespace" };
  }
  if (monkeyConfig.targetNamespaces.some((item) => !allowedNamespaces.has(item))) {
    return { ok: false, message: "targetNamespaces contains a namespace not allowed by K8S_ALLOWED_NAMESPACES" };
  }
  if (!Array.isArray(monkeyConfig.exceptions)) {
    return { ok: false, message: "exceptions must be an array" };
  }
  if (monkeyConfig.exceptions.some((service) => typeof service !== "string" || !knownServices.has(service))) {
    return { ok: false, message: "exceptions contains an unknown service name" };
  }
  return { ok: true, value: monkeyConfig };
}

export function randomId(prefix: string): string {
  const hash = createHash("sha256").update(`${prefix}:${Date.now()}:${Math.random()}`).digest("hex");
  return `${prefix}_${hash.slice(0, 20)}`;
}
