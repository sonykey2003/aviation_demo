import { getRuntimeConfig } from "../config/runtimeConfig";
import { getSessionId, getTelemetryMemberId } from "./session";
import { createTraceparent } from "./traceparent";

type AttributeValue = string | number | boolean;

interface EndPayload {
  traceId: string;
  spanId: string;
  method: string;
  url: string;
  routeOrScreen: string;
  start: number;
}

interface OtlpSpan {
  traceId: string;
  spanId: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: Array<{ key: string; value: Record<string, string | boolean> }>;
  status: { code: 1 | 2 };
}

let queue: OtlpSpan[] = [];
let timer: number | null = null;
let otlpUrl = "";
let deploymentEnvironment = "non-prod";
let serviceVersion = "1.0.0";
let disabled = false;

function toNanos(epochMs: number): string {
  return String(Math.round(epochMs * 1_000_000));
}

function buildValue(value: AttributeValue): Record<string, string | boolean> {
  if (typeof value === "number") {
    if (Number.isInteger(value)) return { intValue: String(value) };
    return { doubleValue: String(value) };
  }
  if (typeof value === "boolean") return { boolValue: value };
  return { stringValue: value };
}

function parseUrl(input: string): { full: string; path: string; server: string } {
  try {
    const url = new URL(input, window.location.origin);
    return {
      full: `${url.origin}${url.pathname}`,
      path: url.pathname,
      server: url.hostname
    };
  } catch {
    return {
      full: input.split("?")[0],
      path: input.split("?")[0],
      server: ""
    };
  }
}

function pushSpan(span: OtlpSpan): void {
  if (disabled) return;
  queue.push(span);
  if (queue.length >= 20) {
    void flushQueue();
  }
}

function ensureTimer(): void {
  if (timer !== null || disabled) return;
  timer = window.setInterval(() => {
    void flushQueue();
  }, 5000);
}

export async function flushQueue(): Promise<void> {
  if (disabled || queue.length === 0 || !otlpUrl) return;
  const spans = queue;
  queue = [];
  const payload = {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: "service.name", value: { stringValue: "straits-air-web" } },
            { key: "service.version", value: { stringValue: serviceVersion } },
            { key: "deployment.environment", value: { stringValue: deploymentEnvironment } },
            { key: "team", value: { stringValue: "digital-web" } },
            { key: "business.unit", value: { stringValue: "digital" } },
            { key: "service.namespace", value: { stringValue: "straits-air" } },
            { key: "telemetry.sdk.name", value: { stringValue: "straits-mini-otlp" } },
            { key: "telemetry.sdk.language", value: { stringValue: "webjs" } }
          ]
        },
        scopeSpans: [{ scope: { name: "straits-mini-otlp", version: "1.0.0" }, spans }]
      }
    ]
  };
  try {
    await fetch(otlpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch {
    // swallow exporter errors by design
  }
}

function toAttributes(values: Record<string, AttributeValue>): Array<{ key: string; value: Record<string, string | boolean> }> {
  return Object.entries(values).map(([key, value]) => ({ key, value: buildValue(value) }));
}

function makeErrorType(result: number | Error): string | null {
  if (result instanceof Error) return "network_error";
  if (result >= 400) return `http_${result}`;
  return null;
}

export function startClientSpan(method: string, url: string, routeOrScreen: string): {
  traceparent: string;
  traceId: string;
  end: (result: number | Error) => void;
} {
  const { traceId, spanId, traceparent } = createTraceparent();
  const payload: EndPayload = {
    traceId,
    spanId,
    method: method.toUpperCase(),
    url,
    routeOrScreen,
    start: Date.now()
  };
  return {
    traceparent,
    traceId,
    end: (result: number | Error) => {
      const { full, path, server } = parseUrl(payload.url);
      const end = Date.now();
      const attrs: Record<string, AttributeValue> = {
        "http.request.method": payload.method,
        "url.full": full,
        "url.path": path,
        "server.address": server,
        "app.route": payload.routeOrScreen,
        "session.id": getSessionId()
      };
      if (typeof result === "number") {
        attrs["http.response.status_code"] = result;
      }
      const memberId = getTelemetryMemberId();
      if (memberId) {
        attrs["member.id"] = memberId;
      }
      const errorType = makeErrorType(result);
      if (errorType) {
        attrs["error.type"] = errorType;
      }
      pushSpan({
        traceId: payload.traceId,
        spanId: payload.spanId,
        name: `HTTP ${payload.method}`,
        kind: 3,
        startTimeUnixNano: toNanos(payload.start),
        endTimeUnixNano: toNanos(end),
        attributes: toAttributes(attrs),
        status: { code: errorType ? 2 : 1 }
      });
    }
  };
}

export function recordRouteChange(route: string): void {
  const { traceId, spanId } = createTraceparent();
  const now = Date.now();
  const attrs: Record<string, AttributeValue> = {
    "app.route": route,
    "session.id": getSessionId()
  };
  const memberId = getTelemetryMemberId();
  if (memberId) attrs["member.id"] = memberId;
  pushSpan({
    traceId,
    spanId,
    name: "route.change",
    kind: 1,
    startTimeUnixNano: toNanos(now),
    endTimeUnixNano: toNanos(now + 1),
    attributes: toAttributes(attrs),
    status: { code: 1 }
  });
}

export function initMiniTracer(): void {
  const config = getRuntimeConfig();
  otlpUrl = config.otlpTracesUrl;
  deploymentEnvironment = config.deploymentEnvironment;
  serviceVersion = config.serviceVersion;
  disabled = !otlpUrl || otlpUrl === "off";
  if (disabled) {
    queue = [];
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    return;
  }
  ensureTimer();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && queue.length > 0) {
      const spans = queue;
      queue = [];
      const body = JSON.stringify({
        resourceSpans: [
          {
            resource: {
              attributes: [
                { key: "service.name", value: { stringValue: "straits-air-web" } },
                { key: "service.version", value: { stringValue: serviceVersion } },
                { key: "deployment.environment", value: { stringValue: deploymentEnvironment } },
                { key: "team", value: { stringValue: "digital-web" } },
                { key: "business.unit", value: { stringValue: "digital" } },
                { key: "service.namespace", value: { stringValue: "straits-air" } },
                { key: "telemetry.sdk.name", value: { stringValue: "straits-mini-otlp" } },
                { key: "telemetry.sdk.language", value: { stringValue: "webjs" } }
              ]
            },
            scopeSpans: [{ scope: { name: "straits-mini-otlp", version: "1.0.0" }, spans }]
          }
        ]
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(otlpUrl, new Blob([body], { type: "application/json" }));
      } else {
        void fetch(otlpUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body
        });
      }
    }
  });
}

export function resetMiniTracerForTests(): void {
  queue = [];
  disabled = false;
  otlpUrl = "";
  deploymentEnvironment = "non-prod";
  serviceVersion = "1.0.0";
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
}
