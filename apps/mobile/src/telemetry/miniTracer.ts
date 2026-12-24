import { Platform } from "react-native";

import { getTelemetryMemberId, getSessionId } from "./session";
import { createTraceparent } from "./traceparent";

type AttributeValue = string | number | boolean;

interface ClientSpan {
  traceId: string;
  spanId: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: Array<{ key: string; value: Record<string, string | number | boolean> }>;
  status: { code: 1 | 2 };
}

interface TracerConfig {
  otlpTracesUrl: string;
  deploymentEnvironment: string;
}

const state: {
  config: TracerConfig;
  queue: ClientSpan[];
  flushTimer: ReturnType<typeof setInterval> | null;
} = {
  config: { otlpTracesUrl: "off", deploymentEnvironment: "non-prod" },
  queue: [],
  flushTimer: null,
};

function nowUnixNano(): string {
  return `${Date.now()}000000`;
}

function toOtlpValue(value: AttributeValue): Record<string, string | number | boolean> {
  if (typeof value === "string") {
    return { stringValue: value };
  }
  if (typeof value === "boolean") {
    return { boolValue: value };
  }
  if (Number.isInteger(value)) {
    return { intValue: String(value) };
  }
  return { doubleValue: value };
}

function pushAttr(
  attrs: Array<{ key: string; value: Record<string, string | number | boolean> }>,
  key: string,
  value: AttributeValue | undefined,
): void {
  if (value === undefined) {
    return;
  }
  attrs.push({ key, value: toOtlpValue(value) });
}

function cleanUrl(input: string): { full: string; path: string; serverAddress: string } {
  try {
    const parsed = new URL(input);
    return {
      full: `${parsed.origin}${parsed.pathname}`,
      path: parsed.pathname,
      serverAddress: parsed.hostname,
    };
  } catch {
    return { full: input, path: input, serverAddress: "" };
  }
}

export function initMiniTracer(config: TracerConfig): void {
  state.config = config;
  if (state.flushTimer) {
    clearInterval(state.flushTimer);
  }
  state.flushTimer = setInterval(() => {
    void flushMiniTracer();
  }, 5000);
}

export function stopMiniTracer(): void {
  if (state.flushTimer) {
    clearInterval(state.flushTimer);
    state.flushTimer = null;
  }
  state.queue = [];
}

function buildResourceAttributes() {
  return [
    { key: "service.name", value: { stringValue: "straits-air-mobile" } },
    { key: "service.version", value: { stringValue: "1.0.0" } },
    { key: "deployment.environment", value: { stringValue: state.config.deploymentEnvironment } },
    { key: "team", value: { stringValue: "digital-mobile" } },
    { key: "business.unit", value: { stringValue: "digital" } },
    { key: "service.namespace", value: { stringValue: "straits-air" } },
    { key: "telemetry.sdk.name", value: { stringValue: "straits-mini-otlp" } },
    { key: "telemetry.sdk.language", value: { stringValue: "js" } },
    { key: "os.name", value: { stringValue: Platform.OS } },
  ];
}

export async function flushMiniTracer(): Promise<void> {
  if (!state.queue.length) {
    return;
  }
  if (!state.config.otlpTracesUrl || state.config.otlpTracesUrl === "off") {
    state.queue = [];
    return;
  }
  const spans = state.queue;
  state.queue = [];
  const body = {
    resourceSpans: [
      {
        resource: {
          attributes: buildResourceAttributes(),
        },
        scopeSpans: [
          {
            scope: { name: "straits-mini-otlp", version: "1.0.0" },
            spans,
          },
        ],
      },
    ],
  };
  try {
    await fetch(state.config.otlpTracesUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // swallow exporter errors in demo client
  }
}

export async function startClientSpan(method: string, url: string, screen: string) {
  const { traceId, spanId, traceparent } = await createTraceparent();
  const started = nowUnixNano();
  const clean = cleanUrl(url);
  const sessionId = await getSessionId();
  return {
    traceparent,
    traceId,
    async end(input: { statusCode?: number; errorType?: string }) {
      const attributes: Array<{ key: string; value: Record<string, string | number | boolean> }> = [];
      pushAttr(attributes, "http.request.method", method.toUpperCase());
      pushAttr(attributes, "url.full", clean.full);
      pushAttr(attributes, "url.path", clean.path);
      pushAttr(attributes, "server.address", clean.serverAddress);
      pushAttr(attributes, "http.response.status_code", input.statusCode);
      pushAttr(attributes, "app.screen", screen);
      pushAttr(attributes, "session.id", sessionId);
      const currentMemberId = getTelemetryMemberId();
      if (currentMemberId) {
        pushAttr(attributes, "member.id", currentMemberId);
      }
      let errorType: string | undefined;
      if (input.errorType) {
        errorType = input.errorType;
      } else if ((input.statusCode ?? 0) >= 400) {
        errorType = `http_${input.statusCode}`;
      }
      if (errorType) {
        pushAttr(attributes, "error.type", errorType);
      }
      const status = errorType ? 2 : 1;
      state.queue.push({
        traceId,
        spanId,
        name: `HTTP ${method.toUpperCase()}`,
        kind: 3,
        startTimeUnixNano: started,
        endTimeUnixNano: nowUnixNano(),
        attributes,
        status: { code: status as 1 | 2 },
      });
      if (state.queue.length >= 20) {
        await flushMiniTracer();
      }
    },
  };
}

export async function trackScreenView(screen: string): Promise<void> {
  const { traceId, spanId } = await createTraceparent();
  const sessionId = await getSessionId();
  const currentMemberId = getTelemetryMemberId();
  const attributes: Array<{ key: string; value: Record<string, string | number | boolean> }> = [];
  pushAttr(attributes, "app.screen", screen);
  pushAttr(attributes, "session.id", sessionId);
  if (currentMemberId) {
    pushAttr(attributes, "member.id", currentMemberId);
  }
  state.queue.push({
    traceId,
    spanId,
    name: "screen.view",
    kind: 1,
    startTimeUnixNano: nowUnixNano(),
    endTimeUnixNano: nowUnixNano(),
    attributes,
    status: { code: 1 },
  });
}
