import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { config } from "../config";
import { logger } from "../logger";
import { shutdownTelemetry } from "../telemetry";

type FaultState = {
  enabled: boolean;
  scenario: string;
  params: Record<string, unknown>;
  activeSince: string | null;
};

type FlagsResponse = {
  service: string;
  revision: number;
  generatedAt: string;
  faults: Record<string, FaultState>;
};

export type ActiveFault = {
  flagKey: string;
  scenario: string;
  params: Record<string, unknown>;
};

export type ExitFn = (code: number) => never;

const STARTUP_TIMEOUT_MS = 2000;
const tracer = trace.getTracer("loyalty-svc");

function timeoutSignal(ms: number): AbortSignal {
  return AbortSignal.timeout(ms);
}

async function fetchFlags(timeoutMs: number): Promise<FlagsResponse | null> {
  try {
    const response = await fetch(`${config.chaosControlUrl}/api/chaos/flags/loyalty-svc`, {
      signal: timeoutSignal(timeoutMs)
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as FlagsResponse;
  } catch {
    return null;
  }
}

export async function checkStartupCrashloop(
  exitFn: ExitFn = (code) => process.exit(code),
  sleeper: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<void> {
  const flags = await fetchFlags(STARTUP_TIMEOUT_MS);
  const crash = flags?.faults.crashLoop;
  if (!crash?.enabled) {
    return;
  }

  const exitCode = Number(crash.params.exitCode ?? 1);
  const delayMs = Number(crash.params.delayMs ?? 2000);
  const span = tracer.startSpan("startup");
  span.setAttribute("chaos.scenario", "loyalty-crashloop");
  span.setAttribute("chaos.injected", true);
  span.setAttribute("chaos.fault", "crashLoop");
  span.setStatus({ code: SpanStatusCode.ERROR, message: "Simulated startup failure (chaos: loyalty-crashloop)" });
  span.recordException(new Error("Simulated startup failure (chaos: loyalty-crashloop)"));
  span.end();
  logger.fatal({ scenario: "loyalty-crashloop" }, "Simulated startup failure (chaos: loyalty-crashloop)");
  await shutdownTelemetry();
  await sleeper(delayMs);
  exitFn(exitCode);
}

@Injectable()
export class ChaosService implements OnModuleInit, OnModuleDestroy {
  private lastGoodPollAt = 0;
  private faults: Record<string, FaultState> = {};
  private pollTimer: NodeJS.Timeout | null = null;
  private leakTimer: NodeJS.Timeout | null = null;
  private leakBuffers: Buffer[] = [];
  private crashLoopInProgress = false;
  public exitFn: ExitFn = (code) => process.exit(code);
  public sleeper: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  public async onModuleInit(): Promise<void> {
    await this.pollOnce(2000);
    this.schedulePolling();
  }

  public onModuleDestroy(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
    }
    if (this.leakTimer) {
      clearInterval(this.leakTimer);
      this.leakTimer = null;
    }
    this.leakBuffers = [];
  }

  public activeFaultIds(): string[] {
    if (this.isStale()) {
      return [];
    }
    return Object.values(this.faults)
      .filter((fault) => fault.enabled)
      .map((fault) => fault.scenario);
  }

  public activeFaults(): ActiveFault[] {
    if (this.isStale()) {
      return [];
    }
    return Object.entries(this.faults)
      .filter(([, fault]) => fault.enabled)
      .map(([flagKey, fault]) => ({
        flagKey,
        scenario: fault.scenario,
        params: fault.params
      }));
  }

  private schedulePolling(): void {
    this.pollTimer = setTimeout(async () => {
      await this.pollOnce(1000);
      this.schedulePolling();
    }, config.chaosPollIntervalMs);
  }

  private async pollOnce(timeoutMs: number): Promise<void> {
    const response = await fetchFlags(timeoutMs);
    if (!response) {
      this.applyMemoryLeakState();
      return;
    }
    this.lastGoodPollAt = Date.now();
    this.faults = response.faults ?? {};
    this.applyMemoryLeakState();
    await this.applyCrashLoopState();
  }

  private applyMemoryLeakState(): void {
    const leak = this.faults.memoryLeak;
    if (!leak?.enabled || this.isStale()) {
      if (this.leakTimer) {
        const span = tracer.startSpan("chaos.inject");
        span.setAttribute("chaos.scenario", "loyalty-memory-leak");
        span.setAttribute("chaos.injected", false);
        span.setAttribute("chaos.fault", "memoryLeak");
        span.setAttribute("chaos.state", "stopped");
        span.end();
        clearInterval(this.leakTimer);
        this.leakTimer = null;
      }
      this.leakBuffers = [];
      return;
    }

    if (this.leakTimer) {
      return;
    }
    const startSpan = tracer.startSpan("chaos.inject");
    startSpan.setAttribute("chaos.scenario", "loyalty-memory-leak");
    startSpan.setAttribute("chaos.injected", true);
    startSpan.setAttribute("chaos.fault", "memoryLeak");
    startSpan.setAttribute("chaos.state", "started");
    startSpan.end();
    const mbPerMinute = Number(leak.params.mbPerMinute ?? 30);
    const perSecondBytes = Math.max(1, Math.floor((mbPerMinute * 1024 * 1024) / 60));
    this.leakTimer = setInterval(() => {
      this.leakBuffers.push(Buffer.alloc(perSecondBytes, 1));
    }, 1000);
  }

  private async applyCrashLoopState(): Promise<void> {
    if (this.crashLoopInProgress || this.isStale()) {
      return;
    }
    const crash = this.faults.crashLoop;
    if (!crash?.enabled) {
      return;
    }
    this.crashLoopInProgress = true;
    const exitCode = Number(crash.params.exitCode ?? 1);
    const delayMs = Number(crash.params.delayMs ?? 2000);
    const span = tracer.startSpan("startup");
    span.setAttribute("chaos.scenario", "loyalty-crashloop");
    span.setAttribute("chaos.injected", true);
    span.setAttribute("chaos.fault", "crashLoop");
    span.setStatus({ code: SpanStatusCode.ERROR, message: "Simulated startup failure (chaos: loyalty-crashloop)" });
    span.recordException(new Error("Simulated startup failure (chaos: loyalty-crashloop)"));
    span.end();
    logger.fatal({ scenario: "loyalty-crashloop" }, "Simulated startup failure (chaos: loyalty-crashloop)");
    await shutdownTelemetry();
    await this.sleeper(delayMs);
    this.exitFn(exitCode);
  }

  private isStale(): boolean {
    return !this.lastGoodPollAt || Date.now() - this.lastGoodPollAt > config.chaosStaleAfterMs;
  }
}
