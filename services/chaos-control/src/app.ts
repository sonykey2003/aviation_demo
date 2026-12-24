import Fastify, { FastifyInstance, FastifyRequest } from "fastify";
import { metrics, SpanStatusCode, trace } from "@opentelemetry/api";
import { existsSync } from "node:fs";
import { GROUPS, SCENARIOS, scenarioById } from "./catalog";
import { PRESETS } from "./presets";
import { projectFlags, versionOverride } from "./flags";
import { validateMonkeyConfig, validateScenarioParams } from "./validation";
import { ApiError, sendError, writeHeaders } from "./http";
import { ErrorFeed } from "./errorsFeed";
import { verifyPin } from "./pin";
import { buildStatus } from "./status";
import { config } from "./config";
import { ChaosStore } from "./state/store";
import { Effects } from "./effects";
import {
  CandidatePod,
  discoverDockerPods,
  discoverK8sPods,
  discoverSimulatedPods
} from "./monkey/targets";
import { monkeyRuntime, scheduleTick } from "./monkey/scheduler";
import { K8sClient } from "./k8s/client";
import { DockerClient } from "./docker/client";
import { LambdaApi } from "./aws/lambda";
import { loggerOptions } from "./logger";
const meter = metrics.getMeter("chaos-control");
const activeScenariosGauge = meter.createObservableGauge("chaos.scenarios.active");
const monkeyTerminationCounter = meter.createCounter("chaos.monkey.terminations");
const tracer = trace.getTracer("chaos-control");
let activeGaugeRegistered = false;

type AppDeps = {
  store: ChaosStore;
  effects: Effects;
  errorFeed: ErrorFeed;
  lambdaApi: LambdaApi;
  k8sClient: K8sClient;
  dockerClient: DockerClient;
  random: () => number;
  now: () => Date;
};

function actorFrom(request: FastifyRequest): string {
  const actor = request.headers["x-chaos-actor"];
  return typeof actor === "string" && actor.trim() ? actor.trim() : "unknown";
}

function requestIp(request: FastifyRequest): string {
  return request.ip ?? "unknown";
}

function requirePin(request: FastifyRequest): void {
  verifyPin(
    typeof request.headers["x-chaos-pin"] === "string"
      ? request.headers["x-chaos-pin"]
      : undefined,
    requestIp(request)
  );
}

function modeForTerminations(): "k8s-delete" | "docker-kill" | "simulated" {
  if (config.chaosMode === "k8s") {
    return "k8s-delete";
  }
  if (config.monkeyDockerKill && existsSync(config.dockerSocketPath)) {
    return "docker-kill";
  }
  return "simulated";
}

function dockerKillAvailable(): boolean {
  return config.monkeyDockerKill && existsSync(config.dockerSocketPath);
}

async function discoverCandidates(deps: AppDeps, stateConfig: { targetNamespaces: string[]; exceptions: string[] }): Promise<CandidatePod[]> {
  if (config.chaosMode === "k8s") {
    return discoverK8sPods(deps.k8sClient, stateConfig.targetNamespaces, stateConfig.exceptions);
  }
  if (dockerKillAvailable()) {
    return discoverDockerPods(
      deps.dockerClient,
      config.composeProjectName,
      stateConfig.targetNamespaces,
      stateConfig.exceptions
    );
  }
  return discoverSimulatedPods(stateConfig.targetNamespaces, stateConfig.exceptions);
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  if (!activeGaugeRegistered) {
    activeScenariosGauge.addCallback((observableResult) => {
      const snapshot = deps.store.snapshot();
      for (const scenario of SCENARIOS) {
        observableResult.observe(snapshot.scenarios[scenario.id]?.enabled ? 1 : 0, {
          "chaos.scenario": scenario.id
        });
      }
    });
    activeGaugeRegistered = true;
  }

  const app = Fastify({
    trustProxy: true,
    logger: loggerOptions
  });

  app.addHook("onRequest", (request, _reply, done) => {
    (request as FastifyRequest & { chaosScenario?: string | null }).chaosScenario = null;
    done();
  });

  app.addHook("onSend", (request, reply, _payload, done) => {
    writeHeaders(request as FastifyRequest & { chaosScenario?: string | null }, reply);
    done();
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      sendError(request as FastifyRequest & { chaosScenario?: string | null }, reply, error);
      return;
    }
    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? Number((error as { statusCode: number }).statusCode)
        : 500;
    if (statusCode >= 400 && statusCode < 500) {
      sendError(
        request as FastifyRequest & { chaosScenario?: string | null },
        reply,
        new ApiError(400, "VALIDATION_ERROR", error instanceof Error ? error.message : "validation error")
      );
      return;
    }
    sendError(
      request as FastifyRequest & { chaosScenario?: string | null },
      reply,
      new ApiError(
        500,
        "INTERNAL_ERROR",
        error instanceof Error ? error.message : "internal error"
      )
    );
  });
  app.setNotFoundHandler((request, reply) => {
    sendError(
      request as FastifyRequest & { chaosScenario?: string | null },
      reply,
      new ApiError(404, "NOT_FOUND", "Route not found")
    );
  });

  app.get("/healthz", async () => {
    const snapshot = deps.store.snapshot();
    const activeFaults = SCENARIOS.filter((scenario) => snapshot.scenarios[scenario.id]?.enabled).map(
      (scenario) => scenario.id
    );
    return {
      service: config.serviceName,
      version: config.serviceVersion,
      status: "ok",
      environment: config.deploymentEnvironment,
      activeFaults,
      time: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime())
    };
  });

  app.get("/api/chaos/flags/:service", async (request) => {
    const params = request.params as { service: string };
    return projectFlags(deps.store.snapshot(), params.service);
  });

  app.get("/api/chaos/flags/:service/version-override", async (request, reply) => {
    const params = request.params as { service: string };
    reply.type("text/plain");
    return versionOverride(deps.store.snapshot(), params.service);
  });

  app.get("/api/chaos/state", async () => {
    const snapshot = deps.store.snapshot();
    const runtime = monkeyRuntime(
      config.chaosMode,
      dockerKillAvailable(),
      snapshot.monkey.config,
      snapshot.monkey.lastKillAt,
      deps.now(),
      config.monkeyTickSeconds
    );
    return deps.store.stateView(runtime, config.chaosMode, config.awsMode);
  });

  app.put("/api/chaos/scenarios/:scenarioId", async (request) => {
    requirePin(request);
    const { scenarioId } = request.params as { scenarioId: string };
    const scenario = scenarioById.get(scenarioId);
    if (!scenario) {
      throw new ApiError(404, "SCENARIO_NOT_FOUND", `Scenario ${scenarioId} was not found`);
    }
    const body = (request.body ?? {}) as { enabled?: boolean; params?: Record<string, unknown> };
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
      throw new ApiError(400, "VALIDATION_ERROR", "enabled must be a boolean");
    }
    const params = body.params ?? {};
    const validated = validateScenarioParams(
      scenario,
      params,
      deps.store.snapshot().scenarios[scenarioId]?.values ?? {}
    );
    if (!validated.ok) {
      throw new ApiError(400, "VALIDATION_ERROR", validated.message);
    }
    const updatedState = await tracer.startActiveSpan("chaos.scenario.update", async (span) => {
      span.setAttribute("chaos.scenario", scenarioId);
      span.setAttribute("chaos.injected", Boolean(body.enabled ?? deps.store.snapshot().scenarios[scenarioId]?.enabled));
      span.setAttribute("chaos.actor", actorFrom(request));
      try {
        const nextState = await deps.store.updateScenario(
          scenarioId,
          {
            enabled: body.enabled,
            values: validated.value
          },
          actorFrom(request)
        );
        await deps.effects.reconcile(nextState);
        app.log.info(
          {
            scenarioId,
            enabled: nextState.scenarios[scenarioId]?.enabled ?? false,
            actor: actorFrom(request)
          },
          "Chaos scenario updated"
        );
        return nextState;
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
    const stateView = deps.store.stateView(
      monkeyRuntime(
        config.chaosMode,
        dockerKillAvailable(),
        updatedState.monkey.config,
        updatedState.monkey.lastKillAt,
        deps.now(),
        config.monkeyTickSeconds
      ),
      config.chaosMode,
      config.awsMode
    ) as { scenarios: Array<{ id: string }> };
    return stateView.scenarios.find((item) => item.id === scenarioId);
  });

  app.post("/api/chaos/reset", async (request) => {
    requirePin(request);
    const state = await tracer.startActiveSpan("chaos.reset", async (span) => {
      span.setAttribute("chaos.scenario", "chaos-reset");
      span.setAttribute("chaos.injected", false);
      span.setAttribute("chaos.actor", actorFrom(request));
      try {
        const nextState = await deps.store.resetAll(actorFrom(request));
        await deps.effects.reconcile(nextState);
        app.log.info({ actor: actorFrom(request) }, "Chaos state reset");
        return nextState;
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
    return deps.store.stateView(
      monkeyRuntime(
        config.chaosMode,
        dockerKillAvailable(),
        state.monkey.config,
        state.monkey.lastKillAt,
        deps.now(),
        config.monkeyTickSeconds
      ),
      config.chaosMode,
      config.awsMode
    );
  });

  app.get("/api/chaos/presets", async () => ({ presets: PRESETS }));

  app.post("/api/chaos/presets/:presetId/apply", async (request) => {
    requirePin(request);
    const { presetId } = request.params as { presetId: string };
    const preset = PRESETS.find((item) => item.id === presetId);
    if (!preset) {
      throw new ApiError(404, "PRESET_NOT_FOUND", `Preset ${presetId} was not found`);
    }
    const state = await tracer.startActiveSpan("chaos.preset.apply", async (span) => {
      span.setAttribute("chaos.scenario", presetId);
      span.setAttribute("chaos.injected", true);
      span.setAttribute("chaos.actor", actorFrom(request));
      try {
        const nextState = await deps.store.applyPreset(preset, actorFrom(request));
        await deps.effects.reconcile(nextState);
        app.log.info({ presetId, actor: actorFrom(request) }, "Chaos preset applied");
        return nextState;
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
    return deps.store.stateView(
      monkeyRuntime(
        config.chaosMode,
        dockerKillAvailable(),
        state.monkey.config,
        state.monkey.lastKillAt,
        deps.now(),
        config.monkeyTickSeconds
      ),
      config.chaosMode,
      config.awsMode
    );
  });

  app.get("/api/chaos/status", async () => {
    return buildStatus(deps.store.snapshot(), deps.lambdaApi);
  });

  app.get("/api/chaos/errors", async (request) => {
    const query = request.query as { limit?: string; since?: string };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : 50;
    return { errors: deps.errorFeed.list(limit, query.since) };
  });

  app.post("/api/chaos/errors", async (request, reply) => {
    const payload = (request.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    deps.errorFeed.add({
      time: typeof payload.time === "string" ? payload.time : now,
      method: String(payload.method ?? ""),
      path: String(payload.path ?? ""),
      route: payload.route ? String(payload.route) : null,
      status: Number(payload.status ?? 0),
      traceId: payload.traceId ? String(payload.traceId) : null,
      service: String(payload.service ?? "gateway"),
      latencyMs: payload.latencyMs === null ? null : Number(payload.latencyMs ?? 0),
      chaosScenario: payload.chaosScenario ? String(payload.chaosScenario) : null,
      source: "gateway"
    });
    reply.code(202);
    return {};
  });

  app.get("/api/chaos/monkey", async () => {
    const snapshot = deps.store.snapshot();
    return {
      config: snapshot.monkey.config,
      runtime: monkeyRuntime(
        config.chaosMode,
        dockerKillAvailable(),
        snapshot.monkey.config,
        snapshot.monkey.lastKillAt,
        deps.now(),
        config.monkeyTickSeconds
      )
    };
  });

  app.put("/api/chaos/monkey", async (request) => {
    requirePin(request);
    const body = request.body as Record<string, unknown>;
    const proposed = body as never;
    const validated = validateMonkeyConfig(proposed);
    if (!validated.ok) {
      throw new ApiError(400, "VALIDATION_ERROR", validated.message);
    }
    const state = await tracer.startActiveSpan("chaos.monkey.config.update", async (span) => {
      span.setAttribute("chaos.scenario", "chaos-monkey");
      span.setAttribute("chaos.injected", validated.value.enabled);
      span.setAttribute("chaos.actor", actorFrom(request));
      try {
        const nextState = await deps.store.setMonkeyConfig(validated.value);
        app.log.info(
          {
            actor: actorFrom(request),
            enabled: nextState.monkey.config.enabled,
            grouping: nextState.monkey.config.grouping
          },
          "Chaos monkey config updated"
        );
        return nextState;
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
    return {
      config: state.monkey.config,
      runtime: monkeyRuntime(
        config.chaosMode,
        dockerKillAvailable(),
        state.monkey.config,
        state.monkey.lastKillAt,
        deps.now(),
        config.monkeyTickSeconds
      )
    };
  });

  app.post("/api/chaos/monkey/unleash", async (request) => {
    requirePin(request);
    const body = (request.body ?? {}) as {
      service?: string | null;
      namespace?: string | null;
      dryRun?: boolean | null;
    };
    const snapshot = deps.store.snapshot();
    const candidates = await discoverCandidates(deps, snapshot.monkey.config);
    const filtered = candidates.filter((candidate) =>
      body.service ? candidate.service === body.service : body.namespace ? candidate.namespace === body.namespace : true
    );
    if (filtered.length === 0) {
      throw new ApiError(409, "NO_ELIGIBLE_TARGET", "No eligible target for monkey termination");
    }
    const result = await scheduleTick({
      mode: modeForTerminations(),
      config: snapshot.monkey.config,
      lastKillAt: snapshot.monkey.lastKillAt,
      trigger: "manual",
      dryRun: body.dryRun ?? snapshot.monkey.config.leashed,
      pods: filtered,
      clients: { k8s: deps.k8sClient, docker: deps.dockerClient },
      deps: { now: deps.now, random: deps.random },
      tickSeconds: config.monkeyTickSeconds,
      ignoreScheduleAndMinTime: true
    });
    if (!result.record) {
      throw new ApiError(409, "NO_ELIGIBLE_TARGET", "No eligible target for monkey termination");
    }
    if (result.updatedLastKillAt !== snapshot.monkey.lastKillAt) {
      await deps.store.setMonkeyLastKillAt(result.updatedLastKillAt);
    }
    await deps.store.addTermination(result.record);
    monkeyTerminationCounter.add(1, { mode: result.record.mode, result: result.record.result });
    app.log.info(
      {
        actor: actorFrom(request),
        mode: result.record.mode,
        result: result.record.result,
        service: result.record.service,
        namespace: result.record.namespace
      },
      "Chaos monkey termination recorded"
    );
    return result.record;
  });

  app.get("/api/chaos/monkey/candidates", async () => {
    const snapshot = deps.store.snapshot();
    const candidates = await discoverCandidates(deps, snapshot.monkey.config);
    const grouped = new Map<string, { namespace: string; service: string; pods: Array<Record<string, unknown>> }>();
    for (const candidate of candidates) {
      const key = `${candidate.namespace}/${candidate.service}`;
      const value = grouped.get(key) ?? {
        namespace: candidate.namespace,
        service: candidate.service,
        pods: []
      };
      value.pods.push({
        name: candidate.name,
        phase: candidate.phase,
        startedAt: candidate.startedAt,
        restarts: candidate.restarts
      });
      grouped.set(key, value);
    }
    return {
      mode: config.chaosMode === "k8s" ? "k8s" : dockerKillAvailable() ? "docker" : "simulated",
      targets: [...grouped.values()]
    };
  });

  app.get("/api/chaos/monkey/terminations", async (request) => {
    const query = request.query as { limit?: string };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : 50;
    const snapshot = deps.store.snapshot();
    return { terminations: snapshot.terminations.slice(0, Math.max(1, Math.min(200, limit))) };
  });

  app.post("/api/chaos/auth/verify", async (request, reply) => {
    const body = (request.body ?? {}) as { pin?: string };
    verifyPin(body.pin, requestIp(request));
    reply.code(204);
    return "";
  });

  app.addHook("onResponse", (request, _reply, done) => {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttribute("chaos.actor", actorFrom(request));
    }
    done();
  });

  return app;
}
