import { URL } from "node:url";

type ServiceTopology = {
  service: string;
  namespace: string;
  runtime: "java" | "dotnet" | "node" | "python" | "kong" | "nginx" | "litellm";
  platform: "k8s" | "compose" | "vm" | "lambda";
  url: string;
  healthPath: string;
  baselineVersion: string | null;
};

function envInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

function envBool(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name];
  if (!raw) {
    return defaultValue;
  }
  return raw.toLowerCase() === "true";
}

function normalizeBaseUrl(value: string): string {
  const url = new URL(value);
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString().replace(/\/+$/, "");
}

export const config = {
  port: envInt("PORT", 8090),
  serviceName: process.env.OTEL_SERVICE_NAME ?? "chaos-control",
  serviceVersion: process.env.SERVICE_VERSION ?? "1.0.0",
  deploymentEnvironment: process.env.DEPLOYMENT_ENVIRONMENT ?? "non-prod",
  chaosStateFile: process.env.CHAOS_STATE_FILE ?? "/data/chaos-state.json",
  chaosMode: (process.env.CHAOS_MODE ?? "compose") as "compose" | "k8s",
  awsMode: (process.env.AWS_MODE ?? "local") as "local" | "aws",
  chaosPin: process.env.CHAOS_PIN ?? "",
  monkeyTickSeconds: envInt("MONKEY_TICK_SECONDS", 30),
  monkeyDockerKill: envBool("MONKEY_DOCKER_KILL", false),
  dockerSocketPath: process.env.DOCKER_SOCKET_PATH ?? "/var/run/docker.sock",
  composeProjectName: process.env.COMPOSE_PROJECT_NAME ?? "straits-air",
  k8sAllowedNamespaces: (process.env.K8S_ALLOWED_NAMESPACES ?? "web,core,ai,data")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean),
  awsRegion: process.env.AWS_REGION ?? "ap-southeast-1",
  boardingPassLambdaName: process.env.BOARDING_PASS_LAMBDA_NAME ?? "straits-air-boarding-pass",
  observability: {
    traceUrlTemplate: process.env.OBS_TRACE_URL_TEMPLATE ?? "",
    logsUrlTemplate: process.env.OBS_LOGS_URL_TEMPLATE ?? "",
    serviceMapUrl: process.env.OBS_SERVICE_MAP_URL ?? "",
    infraUrl: process.env.OBS_INFRA_URL ?? "",
    rumUrl: process.env.OBS_RUM_URL ?? "",
    aiUrl: process.env.OBS_AI_URL ?? ""
  },
  urls: {
    web: normalizeBaseUrl(process.env.WEB_URL ?? "http://web:8080"),
    gateway: normalizeBaseUrl(process.env.GATEWAY_URL ?? "http://gateway:8000"),
    booking: normalizeBaseUrl(process.env.BOOKING_SVC_URL ?? "http://booking-svc:8081"),
    loyalty: normalizeBaseUrl(process.env.LOYALTY_SVC_URL ?? "http://loyalty-svc:8082"),
    checkin: normalizeBaseUrl(process.env.CHECKIN_SVC_URL ?? "http://checkin-svc:8083"),
    assistant: normalizeBaseUrl(process.env.ASSISTANT_SVC_URL ?? "http://assistant-svc:8084"),
    fares: normalizeBaseUrl(process.env.LEGACY_FARES_URL ?? "http://legacy-fares:8085"),
    notify: normalizeBaseUrl(process.env.NOTIFY_WORKER_URL ?? "http://notify-worker:8086"),
    mockLlm: normalizeBaseUrl(process.env.MOCK_LLM_URL ?? "http://mock-llm:8087"),
    boardingPassRunner: normalizeBaseUrl(
      process.env.BOARDING_PASS_RUNNER_URL ?? "http://boarding-pass-runner:8088"
    ),
    litellm: normalizeBaseUrl(process.env.LITELLM_URL ?? "http://litellm:4000"),
    chaos: normalizeBaseUrl(process.env.CHAOS_CONTROL_URL ?? "http://chaos-control:8090")
  }
};

export const serviceTopology: ServiceTopology[] = [
  { service: "web", namespace: "web", runtime: "nginx", platform: "k8s", url: config.urls.web, healthPath: "/healthz", baselineVersion: "1.0.0" },
  { service: "gateway", namespace: "web", runtime: "kong", platform: "k8s", url: config.urls.gateway, healthPath: "/healthz", baselineVersion: "3.9.5-straits.1" },
  { service: "booking-svc", namespace: "core", runtime: "java", platform: "k8s", url: config.urls.booking, healthPath: "/healthz", baselineVersion: "1.4.2" },
  { service: "loyalty-svc", namespace: "core", runtime: "node", platform: "k8s", url: config.urls.loyalty, healthPath: "/healthz", baselineVersion: "2.3.0" },
  { service: "checkin-svc", namespace: "core", runtime: "python", platform: "k8s", url: config.urls.checkin, healthPath: "/healthz", baselineVersion: "1.8.1" },
  { service: "notify-worker", namespace: "core", runtime: "python", platform: "k8s", url: config.urls.notify, healthPath: "/healthz", baselineVersion: "1.2.0" },
  { service: "legacy-fares", namespace: "core", runtime: "dotnet", platform: "vm", url: config.urls.fares, healthPath: "/healthz", baselineVersion: "3.1.7" },
  { service: "assistant-svc", namespace: "ai", runtime: "python", platform: "k8s", url: config.urls.assistant, healthPath: "/healthz", baselineVersion: "0.9.0" },
  { service: "mock-llm", namespace: "ai", runtime: "python", platform: "k8s", url: config.urls.mockLlm, healthPath: "/healthz", baselineVersion: "0.1.0" },
  { service: "litellm", namespace: "ai", runtime: "litellm", platform: "k8s", url: config.urls.litellm, healthPath: "/health/liveliness", baselineVersion: "1.108.35-lts" },
  { service: "boarding-pass-lambda", namespace: "core", runtime: "python", platform: "lambda", url: config.urls.boardingPassRunner, healthPath: "/healthz", baselineVersion: "1.0.3" },
  { service: "chaos-control", namespace: "core", runtime: "node", platform: "k8s", url: config.urls.chaos, healthPath: "/healthz", baselineVersion: "1.0.0" }
];
