import { randomId } from "../validation";
import { MonkeyConfig, MonkeyRuntime, TerminationRecord } from "../types";
import { CandidatePod, selectTarget } from "./targets";
import { terminateTarget } from "./terminators";
import { currentTrace } from "../http";
import { SpanStatusCode, trace } from "@opentelemetry/api";

type SchedulerDeps = {
  now: () => Date;
  random: () => number;
};

const defaultDeps: SchedulerDeps = {
  now: () => new Date(),
  random: () => Math.random()
};

function inWindow(now: Date, config: MonkeyConfig): boolean {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: config.schedule.timezone,
    hour: "2-digit",
    hour12: false,
    weekday: "short"
  }).formatToParts(now);
  const hour = Number(date.find((part) => part.type === "hour")?.value ?? "0");
  const weekday = date.find((part) => part.type === "weekday")?.value ?? "Mon";
  if (config.schedule.weekdaysOnly && ["Sat", "Sun"].includes(weekday)) {
    return false;
  }
  return hour >= config.schedule.startHour && hour < config.schedule.endHour;
}

export function monkeyRuntime(
  mode: "compose" | "k8s",
  dockerKillEnabled: boolean,
  config: MonkeyConfig,
  lastKillAt: string | null,
  now: Date,
  tickSeconds: number
): MonkeyRuntime {
  const terminationMode =
    mode === "k8s"
      ? "k8s-delete"
      : dockerKillEnabled
        ? "docker-kill"
        : "simulated";
  const withinSchedule = inWindow(now, config);
  const nextEligibleAt =
    lastKillAt === null
      ? null
      : new Date(new Date(lastKillAt).getTime() + config.minTimeBetweenKillsMinutes * 60_000).toISOString();
  return {
    terminationMode,
    inSchedule: withinSchedule,
    lastKillAt,
    nextEligibleAt,
    tickSeconds
  };
}

export async function scheduleTick(args: {
  mode: "k8s-delete" | "docker-kill" | "simulated";
  config: MonkeyConfig;
  lastKillAt: string | null;
  trigger: "schedule" | "manual";
  dryRun: boolean;
  pods: CandidatePod[];
  clients: { k8s?: import("../k8s/client").K8sClient; docker?: import("../docker/client").DockerClient };
  deps?: Partial<SchedulerDeps>;
  tickSeconds?: number;
  ignoreScheduleAndMinTime?: boolean;
}): Promise<{
  record: TerminationRecord | null;
  updatedLastKillAt: string | null;
}> {
  const deps = { ...defaultDeps, ...(args.deps ?? {}) };
  const now = deps.now();
  const nowIso = now.toISOString();

  if (!args.ignoreScheduleAndMinTime) {
    if (!args.config.enabled) {
      return { record: null, updatedLastKillAt: args.lastKillAt };
    }
    if (!inWindow(now, args.config)) {
      return { record: null, updatedLastKillAt: args.lastKillAt };
    }
    if (args.lastKillAt) {
      const elapsedMs = now.getTime() - new Date(args.lastKillAt).getTime();
      if (elapsedMs < args.config.minTimeBetweenKillsMinutes * 60_000) {
        return { record: null, updatedLastKillAt: args.lastKillAt };
      }
    }
    const tickSeconds = args.tickSeconds ?? 30;
    const probability = 1 - Math.exp(-tickSeconds / (args.config.meanTimeBetweenKillsMinutes * 60));
    if (deps.random() > probability) {
      return { record: null, updatedLastKillAt: args.lastKillAt };
    }
  }

  const target = selectTarget(args.pods, args.config.grouping, deps.random);
  if (!target) {
    return {
      record: {
        id: randomId("t"),
        time: nowIso,
        trigger: args.trigger,
        grouping: args.config.grouping,
        namespace: "",
        service: "",
        pod: "",
        mode: args.mode,
        result: "skipped",
        reason: "NO_ELIGIBLE_TARGET",
        traceId: currentTrace().traceId || null
      },
      updatedLastKillAt: args.lastKillAt
    };
  }

  const span = trace.getTracer("chaos-control").startSpan("chaos.monkey.terminate");
  span.setAttribute("chaos.scenario", "chaos-monkey");
  span.setAttribute("chaos.injected", !args.dryRun);
  span.setAttribute("chaos.monkey.grouping", args.config.grouping);
  span.setAttribute("chaos.monkey.trigger", args.trigger);
  span.setAttribute("k8s.namespace.name", target.namespace);
  span.setAttribute("k8s.pod.name", target.name);
  const outcome = await terminateTarget(args.mode, target, args.dryRun, args.clients);
  if (outcome.result === "failed") {
    span.setStatus({ code: SpanStatusCode.ERROR, message: outcome.reason });
  }
  const spanTraceId = span.spanContext().traceId;
  span.end();
  const record: TerminationRecord = {
    id: randomId("t"),
    time: nowIso,
    trigger: args.trigger,
    grouping: args.config.grouping,
    namespace: target.namespace,
    service: target.service,
    pod: target.name,
    mode: outcome.mode,
    result: outcome.result === "failed" ? "failed" : outcome.result,
    reason: outcome.reason,
    traceId: spanTraceId || currentTrace().traceId || null
  };
  return {
    record,
    updatedLastKillAt: outcome.result === "failed" ? args.lastKillAt : nowIso
  };
}
