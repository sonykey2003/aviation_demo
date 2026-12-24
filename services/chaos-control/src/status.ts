import { config, serviceTopology } from "./config";
import { expectedFaultIdsForService } from "./flags";
import { PersistedState } from "./types";
import { LambdaApi } from "./aws/lambda";

type StatusCache = {
  expiresAt: number;
  payload: Record<string, unknown> | null;
};

const cache: StatusCache = {
  expiresAt: 0,
  payload: null
};

async function fetchHealth(url: string, timeoutMs = 1500): Promise<{
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  body: Record<string, unknown> | null;
  error: string | null;
}> {
  const start = Date.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    return {
      reachable: response.ok,
      statusCode: response.status,
      latencyMs: Date.now() - start,
      body,
      error: null
    };
  } catch (error) {
    return {
      reachable: false,
      statusCode: null,
      latencyMs: null,
      body: null,
      error: error instanceof Error ? error.message : "request failed"
    };
  }
}

function litellmHealthToCommon(payload: Record<string, unknown> | null): Record<string, unknown> {
  if (!payload) {
    return {};
  }
  return {
    service: "litellm",
    version: "1.108.35-lts",
    status: payload.status ?? "ok",
    activeFaults: []
  };
}

export async function buildStatus(
  state: PersistedState,
  lambdaApi: LambdaApi,
  force = false
): Promise<Record<string, unknown>> {
  const now = Date.now();
  if (!force && cache.payload && cache.expiresAt > now) {
    return cache.payload;
  }

  const services = await Promise.all(
    serviceTopology.map(async (service) => {
      if (service.service === "boarding-pass-lambda" && config.awsMode === "aws") {
        return null;
      }
      const health = await fetchHealth(`${service.url}${service.healthPath}`);
      const body =
        service.service === "litellm" ? litellmHealthToCommon(health.body) : health.body ?? {};
      return {
        service: service.service,
        namespace: service.namespace,
        runtime: service.runtime,
        platform: service.platform,
        url: `${service.url}${service.healthPath}`,
        reachable: health.reachable,
        httpStatus: health.statusCode,
        latencyMs: health.latencyMs,
        status: (body.status as string) ?? (health.reachable ? "ok" : "down"),
        version: (body.version as string | null) ?? null,
        baselineVersion: service.baselineVersion,
        activeFaults: Array.isArray(body.activeFaults) ? body.activeFaults : [],
        expectedFaults: expectedFaultIdsForService(state, service.service),
        error: health.error
      };
    })
  );

  let lambdaStatus: Record<string, unknown> = {
    functionName: config.boardingPassLambdaName,
    mode: config.awsMode,
    reservedConcurrency: null,
    lastModified: null,
    state: null,
    error: null
  };

  if (config.awsMode === "aws") {
    try {
      const functionConfig = await lambdaApi.getFunctionConfig(config.boardingPassLambdaName);
      const concurrency = await lambdaApi.getConcurrency(config.boardingPassLambdaName);
      lambdaStatus = {
        functionName: config.boardingPassLambdaName,
        mode: "aws",
        reservedConcurrency: concurrency,
        lastModified: functionConfig.lastModified,
        state: functionConfig.state,
        error: null
      };
    } catch (error) {
      lambdaStatus = {
        functionName: config.boardingPassLambdaName,
        mode: "aws",
        reservedConcurrency: null,
        lastModified: null,
        state: null,
        error: error instanceof Error ? error.message : "lambda status unavailable"
      };
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    mode: config.chaosMode,
    services: services.filter(Boolean),
    lambda: lambdaStatus
  };

  cache.payload = payload;
  cache.expiresAt = Date.now() + 3000;
  return payload;
}
