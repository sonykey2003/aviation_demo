import { getRuntimeConfig } from "../config/runtimeConfig";
import { getToken } from "../lib/storage";
import { startClientSpan } from "../telemetry";
import type { ErrorShape } from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  traceId: string;
  service: string;
  chaos: string | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    traceId: string;
    service: string;
    chaos: string | null;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.traceId = params.traceId;
    this.service = params.service;
    this.chaos = params.chaos;
  }
}

interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  authToken?: string;
  timeoutMs?: number;
  route?: string;
  headers?: Record<string, string>;
}

interface ApiFetchResult<T> {
  data: T;
  traceId: string;
}

function stripSlashes(base: string, path: string): string {
  const left = base.replace(/\/+$/, "");
  const right = path.startsWith("/") ? path : `/${path}`;
  return `${left}${right}`;
}

function parseError(
  status: number,
  data: unknown,
  headers: Headers,
  fallbackTraceId: string
): ApiError {
  const shape = data as Partial<ErrorShape>;
  const traceId = shape.error?.traceId || headers.get("X-Trace-Id") || fallbackTraceId;
  return new ApiError({
    status: shape.error?.status ?? status,
    code: shape.error?.code ?? "INTERNAL_ERROR",
    message: shape.error?.message ?? "Request failed",
    traceId,
    service: shape.error?.service ?? "unknown",
    chaos: shape.error?.chaos ?? null
  });
}

function parseJsonOrNull(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function apiFetchWithMeta<T>(path: string, options: ApiFetchOptions = {}): Promise<ApiFetchResult<T>> {
  const config = getRuntimeConfig();
  const url = path.startsWith("http") ? path : stripSlashes(config.apiBaseUrl, path);
  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 15000;
  const span = startClientSpan(method, url, options.route ?? window.location.pathname);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = {
    Accept: "application/json",
    traceparent: span.traceparent,
    ...options.headers
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const token = options.authToken ?? (options.auth ? getToken() : null);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    const text = await response.text();
    const data = parseJsonOrNull(text);
    const responseTraceId = ((data as Partial<ErrorShape> | null)?.error?.traceId ||
      response.headers.get("X-Trace-Id") ||
      span.traceId) as string;
    if (!response.ok) {
      span.end(response.status);
      throw parseError(response.status, data, response.headers, responseTraceId);
    }
    span.end(response.status);
    return { data: data as T, traceId: responseTraceId };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    span.end(error instanceof Error ? error : new Error("network_error"));
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError({
        status: 504,
        code: "UPSTREAM_TIMEOUT",
        message: "Request timed out",
        traceId: span.traceId,
        service: "web",
        chaos: null
      });
    }
    if (error instanceof Error) {
      throw new ApiError({
        status: 503,
        code: "SERVICE_UNAVAILABLE",
        message: error.message || "Network request failed",
        traceId: span.traceId,
        service: "web",
        chaos: null
      });
    }
    throw new ApiError({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Network request failed",
      traceId: span.traceId,
      service: "web",
      chaos: null
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { data } = await apiFetchWithMeta<T>(path, options);
  return data;
}
