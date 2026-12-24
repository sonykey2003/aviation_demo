import { PersistedState } from "./types";
import { config, serviceTopology } from "./config";
import { LambdaApi } from "./aws/lambda";
import { K8sClient } from "./k8s/client";
import { logger } from "./logger";
import { SpanStatusCode, trace } from "@opentelemetry/api";

type EffectDeps = {
  lambdaApi: LambdaApi;
  k8sClient: K8sClient;
};

function isScenarioEnabled(state: PersistedState, id: string): boolean {
  return Boolean(state.scenarios[id]?.enabled);
}

export class Effects {
  private readonly deps: EffectDeps;
  private coldStartTimer: NodeJS.Timeout | null = null;
  private lastColdStartNonce = "0";
  private lastThrottleEnabled: boolean | null = null;
  private lastColdStartEnabled: boolean | null = null;
  private lastColdStartIntervalSeconds: number | null = null;
  private lastBadDeployVersion: string | null = null;
  private baselineBookingVersion: string | null = null;

  public constructor(deps: EffectDeps) {
    this.deps = deps;
  }

  public async reconcile(state: PersistedState): Promise<void> {
    await this.applyLambdaThrottle(state);
    await this.applyBookingBadDeploy(state);
    await this.applyColdStartMode(state);
  }

  public async stop(): Promise<void> {
    if (this.coldStartTimer) {
      clearInterval(this.coldStartTimer);
      this.coldStartTimer = null;
    }
  }

  private async applyLambdaThrottle(state: PersistedState): Promise<void> {
    if (config.awsMode !== "aws") {
      return;
    }
    const enabled = isScenarioEnabled(state, "lambda-throttle");
    if (this.lastThrottleEnabled === enabled) {
      return;
    }
    try {
      const current = await this.deps.lambdaApi.getConcurrency(config.boardingPassLambdaName);
      if (enabled && current !== 0) {
        await this.deps.lambdaApi.setThrottle(config.boardingPassLambdaName);
        logger.info({ scenario: "lambda-throttle", enabled: true }, "Applied lambda throttle effect");
      } else if (!enabled && current === 0) {
        await this.deps.lambdaApi.clearThrottle(config.boardingPassLambdaName);
        logger.info({ scenario: "lambda-throttle", enabled: false }, "Cleared lambda throttle effect");
      }
      this.lastThrottleEnabled = enabled;
    } catch (error) {
      this.recordEffectError("lambda-throttle", error);
    }
  }

  private async applyColdStartMode(state: PersistedState): Promise<void> {
    const enabled = isScenarioEnabled(state, "lambda-cold-start");
    const intervalSeconds = Number(state.scenarios["lambda-cold-start"]?.values.intervalSeconds ?? 60);
    if (config.awsMode !== "aws") {
      if (!enabled && this.coldStartTimer) {
        clearInterval(this.coldStartTimer);
        this.coldStartTimer = null;
      }
      return;
    }

    if (!enabled) {
      if (this.lastColdStartEnabled === false) {
        return;
      }
      if (this.coldStartTimer) {
        clearInterval(this.coldStartTimer);
        this.coldStartTimer = null;
      }
      try {
        const current = await this.deps.lambdaApi.getFunctionConfig(config.boardingPassLambdaName);
        if ((current.env.CHAOS_SCENARIO ?? "") !== "") {
          await this.deps.lambdaApi.updateEnv(config.boardingPassLambdaName, {
            ...current.env,
            CHAOS_SCENARIO: ""
          });
          logger.info(
            { scenario: "lambda-cold-start", enabled: false },
            "Cleared lambda cold-start effect"
          );
        }
        this.lastColdStartEnabled = false;
        this.lastColdStartIntervalSeconds = null;
      } catch (error) {
        this.recordEffectError("lambda-cold-start", error);
      }
      return;
    }

    if (
      this.lastColdStartEnabled === true &&
      this.lastColdStartIntervalSeconds === intervalSeconds &&
      this.coldStartTimer
    ) {
      return;
    }
    if (this.coldStartTimer) {
      clearInterval(this.coldStartTimer);
    }

    const applyNonce = async (): Promise<void> => {
      try {
        const current = await this.deps.lambdaApi.getFunctionConfig(config.boardingPassLambdaName);
        this.lastColdStartNonce = `${Date.now()}`;
        await this.deps.lambdaApi.updateEnv(config.boardingPassLambdaName, {
          ...current.env,
          CHAOS_SCENARIO: "lambda-cold-start",
          CHAOS_COLD_START_NONCE: this.lastColdStartNonce
        });
        logger.info(
          { scenario: "lambda-cold-start", nonce: this.lastColdStartNonce },
          "Applied lambda cold-start effect"
        );
      } catch (error) {
        this.recordEffectError("lambda-cold-start", error);
      }
    };

    await applyNonce();
    this.coldStartTimer = setInterval(() => {
      void applyNonce();
    }, Math.max(30, intervalSeconds) * 1000);
    this.lastColdStartEnabled = true;
    this.lastColdStartIntervalSeconds = intervalSeconds;
  }

  private async applyBookingBadDeploy(state: PersistedState): Promise<void> {
    if (config.chaosMode !== "k8s") {
      return;
    }
    const scenario = state.scenarios["booking-bad-deploy"];
    const baseline = await this.getBookingBaselineVersion();
    const version = scenario?.enabled ? String(scenario.values.version ?? "2.0.1-bad") : baseline;
    if (this.lastBadDeployVersion === version) {
      return;
    }
    try {
      const deployment = await this.deps.k8sClient.getDeployment("core", "booking-svc");
      const metadata = (deployment.metadata ?? {}) as Record<string, unknown>;
      const spec = (deployment.spec ?? {}) as Record<string, unknown>;
      const template = (spec.template ?? {}) as Record<string, unknown>;
      const templateMetadata = (template.metadata ?? {}) as Record<string, unknown>;
      const annotations = (templateMetadata.annotations ?? {}) as Record<string, string>;
      const currentVersion = annotations["straits.air/chaos-version"];
      if (!scenario?.enabled && currentVersion === undefined) {
        this.lastBadDeployVersion = baseline;
        return;
      }
      if (currentVersion === version) {
        this.lastBadDeployVersion = version;
        return;
      }
      await this.deps.k8sClient.patchDeployment("core", "booking-svc", {
        metadata: {
          labels: {
            "app.kubernetes.io/version": version
          }
        },
        spec: {
          template: {
            metadata: {
              annotations: {
                "straits.air/chaos-redeploy-at": new Date().toISOString(),
                "straits.air/chaos-version": version
              },
              labels: {
                "app.kubernetes.io/version": version
              }
            }
          }
        }
      });
      this.lastBadDeployVersion = version;
      logger.info({ scenario: "booking-bad-deploy", version }, "Applied booking bad-deploy effect");
    } catch (error) {
      this.recordEffectError("booking-bad-deploy", error);
    }
  }

  private async getBookingBaselineVersion(): Promise<string> {
    if (this.baselineBookingVersion) {
      return this.baselineBookingVersion;
    }
    if (config.chaosMode !== "k8s") {
      this.baselineBookingVersion =
        serviceTopology.find((service) => service.service === "booking-svc")?.baselineVersion ?? "1.4.2";
      return this.baselineBookingVersion;
    }
    try {
      const deployment = await this.deps.k8sClient.getDeployment("core", "booking-svc");
      const spec = (deployment.spec ?? {}) as Record<string, unknown>;
      const template = (spec.template ?? {}) as Record<string, unknown>;
      const podSpec = (template.spec ?? {}) as Record<string, unknown>;
      const containers = (podSpec.containers ?? []) as Array<Record<string, unknown>>;
      const booking = containers.find((container) => container.name === "booking-svc");
      const env = ((booking?.env as Array<Record<string, unknown>> | undefined) ?? []).find(
        (item) => item.name === "BASELINE_VERSION"
      );
      const baseline =
        (typeof env?.value === "string" && env.value) ||
        serviceTopology.find((service) => service.service === "booking-svc")?.baselineVersion ||
        "1.4.2";
      this.baselineBookingVersion = baseline;
      return baseline;
    } catch {
      this.baselineBookingVersion =
        serviceTopology.find((service) => service.service === "booking-svc")?.baselineVersion ?? "1.4.2";
      return this.baselineBookingVersion;
    }
  }

  private recordEffectError(scenario: string, error: unknown): void {
    const message = error instanceof Error ? error.message : "effect failed";
    logger.warn({ scenario, "error.message": message }, "Chaos effect failed");
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttribute("chaos.scenario", scenario);
      span.setAttribute("chaos.injected", false);
      span.setAttribute("error.type", "effect_error");
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message });
    }
  }
}
