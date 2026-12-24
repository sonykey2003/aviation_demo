import { URL } from "node:url";

type AppConfig = {
  port: number;
  serviceName: string;
  serviceVersion: string;
  deploymentEnvironment: string;
  mysql: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
  bookingSvcUrl: string;
  chaosControlUrl: string;
  chaosPollIntervalMs: number;
  chaosStaleAfterMs: number;
  authTokenSecret: string;
  authTokenTtlSeconds: number;
  internalAdminToken: string;
  logLevel: string;
};

function envInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

function cleanBaseUrl(value: string): string {
  const parsed = new URL(value);
  parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  return parsed.toString().replace(/\/+$/, "");
}

export const config: AppConfig = {
  port: envInt("PORT", 8082),
  serviceName: process.env.OTEL_SERVICE_NAME ?? "loyalty-svc",
  serviceVersion: process.env.SERVICE_VERSION ?? "2.3.0",
  deploymentEnvironment: process.env.DEPLOYMENT_ENVIRONMENT ?? "non-prod",
  mysql: {
    host: process.env.MYSQL_HOST ?? "mysql",
    port: envInt("MYSQL_PORT", 3306),
    database: process.env.MYSQL_DATABASE ?? "straits_loyalty",
    user: process.env.MYSQL_USER ?? "loyalty",
    password: process.env.MYSQL_PASSWORD ?? ""
  },
  bookingSvcUrl: cleanBaseUrl(process.env.BOOKING_SVC_URL ?? "http://booking-svc:8081"),
  chaosControlUrl: cleanBaseUrl(process.env.CHAOS_CONTROL_URL ?? "http://chaos-control:8090"),
  chaosPollIntervalMs: envInt("CHAOS_POLL_INTERVAL_MS", 5000),
  chaosStaleAfterMs: envInt("CHAOS_STALE_AFTER_MS", 15000),
  authTokenSecret: process.env.AUTH_TOKEN_SECRET ?? "",
  authTokenTtlSeconds: envInt("AUTH_TOKEN_TTL_SECONDS", 3600),
  internalAdminToken: process.env.INTERNAL_ADMIN_TOKEN ?? "",
  logLevel: process.env.LOG_LEVEL ?? "info"
};
