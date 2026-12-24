import "./telemetry";
import { buildApp } from "./app";
import { config } from "./config";
import { ChaosStore } from "./state/store";
import { ErrorFeed } from "./errorsFeed";
import { LambdaApi } from "./aws/lambda";
import { K8sClient } from "./k8s/client";
import { DockerClient } from "./docker/client";
import { Effects } from "./effects";
import { monkeyRuntime, scheduleTick } from "./monkey/scheduler";
import {
  discoverDockerPods,
  discoverK8sPods,
  discoverSimulatedPods
} from "./monkey/targets";
import { existsSync } from "node:fs";
import { logger } from "./logger";
import { metrics, SpanStatusCode, trace } from "@opentelemetry/api";

const meter = metrics.getMeter("chaos-control");
const monkeyTerminationCounter = meter.createCounter("chaos.monkey.terminations");
const tracer = trace.getTracer("chaos-control");

async function main(): Promise<void> {
  const store = new ChaosStore();
  await store.init();

  const lambdaApi = new LambdaApi();
  const k8sClient = new K8sClient();
  const dockerClient = new DockerClient(config.dockerSocketPath);
  const effects = new Effects({ lambdaApi, k8sClient });
  await effects.reconcile(store.snapshot());

  const app = await buildApp({
    store,
    effects,
    errorFeed: new ErrorFeed(),
    lambdaApi,
    k8sClient,
    dockerClient,
    random: () => Math.random(),
    now: () => new Date()
  });

  const modeForTerminations = (): "k8s-delete" | "docker-kill" | "simulated" => {
    if (config.chaosMode === "k8s") {
      return "k8s-delete";
    }
    if (config.monkeyDockerKill && existsSync(config.dockerSocketPath)) {
      return "docker-kill";
    }
    return "simulated";
  };

  const discoverCandidates = async (targetNamespaces: string[], exceptions: string[]) => {
    if (config.chaosMode === "k8s") {
      return discoverK8sPods(k8sClient, targetNamespaces, exceptions);
    }
    if (config.monkeyDockerKill && existsSync(config.dockerSocketPath)) {
      return discoverDockerPods(dockerClient, config.composeProjectName, targetNamespaces, exceptions);
    }
    return discoverSimulatedPods(targetNamespaces, exceptions);
  };

  const tick = async (): Promise<void> => {
    try {
      const snapshot = store.snapshot();
      if (!snapshot.monkey.config.enabled) {
        return;
      }
      const runtime = monkeyRuntime(
        config.chaosMode,
        config.monkeyDockerKill && existsSync(config.dockerSocketPath),
        snapshot.monkey.config,
        snapshot.monkey.lastKillAt,
        new Date(),
        config.monkeyTickSeconds
      );
      if (!runtime.inSchedule) {
        return;
      }
      const candidates = await discoverCandidates(
        snapshot.monkey.config.targetNamespaces,
        snapshot.monkey.config.exceptions
      );
      const outcome = await scheduleTick({
        mode: modeForTerminations(),
        config: snapshot.monkey.config,
        lastKillAt: snapshot.monkey.lastKillAt,
        trigger: "schedule",
        dryRun: snapshot.monkey.config.leashed,
        pods: candidates,
        clients: { k8s: k8sClient, docker: dockerClient },
        tickSeconds: config.monkeyTickSeconds
      });
      if (outcome.record) {
        await store.addTermination(outcome.record);
        monkeyTerminationCounter.add(1, { mode: outcome.record.mode, result: outcome.record.result });
        logger.info(
          {
            mode: outcome.record.mode,
            result: outcome.record.result,
            service: outcome.record.service,
            namespace: outcome.record.namespace
          },
          "Chaos monkey schedule tick recorded"
        );
      }
      if (outcome.updatedLastKillAt !== snapshot.monkey.lastKillAt) {
        await store.setMonkeyLastKillAt(outcome.updatedLastKillAt);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "monkey tick failed";
      logger.warn({ "error.message": message }, "Chaos monkey tick failed");
      const span = tracer.startSpan("chaos.monkey.tick");
      span.setAttribute("chaos.scenario", "chaos-monkey");
      span.setAttribute("chaos.injected", false);
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message });
      span.end();
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, config.monkeyTickSeconds * 1000);

  process.on("SIGTERM", () => {
    clearInterval(timer);
    void effects.stop();
  });
  process.on("SIGINT", () => {
    clearInterval(timer);
    void effects.stop();
  });
  process.on("unhandledRejection", (reason) => {
    logger.warn(
      { "error.message": reason instanceof Error ? reason.message : String(reason) },
      "Unhandled promise rejection"
    );
  });

  await app.listen({ host: "0.0.0.0", port: config.port });
}

void main().catch((error) => {
  logger.error({ err: error }, "Failed to start chaos-control");
  process.exit(1);
});
