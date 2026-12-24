import { resolveRuntimeConfig } from "../config";
import { startClientSpan } from "../telemetry/miniTracer";
import { getStoredJson, storageKeys } from "../lib/storage";

import type { ApiErrorResponse } from "./types";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly traceId: string,
    public readonly chaos: string | null,
    public readonly service: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  timeoutMs?: number;
  screen: string;
}

function extractError(raw: unknown): ApiErrorResponse["error"] | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as { error?: ApiErrorResponse["error"] };
  return obj.error ?? null;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions): Promise<T> {
  const config = await resolveRuntimeConfig();
  const method = options.method ?? "GET";
  const url = `${config.apiBaseUrl}${path}`;
  const timeoutMs = options.timeoutMs ?? 15000;
  const span = await startClientSpan(method, url, options.screen);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      traceparent: span.traceparent,
    };
    if (options.body) {
      headers["Content-Type"] = "application/json";
    }
    if (options.auth) {
      const token = await getStoredJson<string>(storageKeys.token);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
    const response = await fetch(url, {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const responseText = await response.text();
    let json: unknown = {};
    if (responseText) {
      try {
        json = JSON.parse(responseText) as unknown;
      } catch {
        json = null;
      }
    }
    if (!response.ok) {
      const parsed = extractError(json);
      const traceId = parsed?.traceId || response.headers.get("X-Trace-Id") || span.traceId;
      await span.end({ statusCode: response.status });
      throw new ApiError(
        response.status,
        parsed?.code ?? "INTERNAL_ERROR",
        parsed?.message ?? "Request failed",
        traceId,
        parsed?.chaos ?? null,
        parsed?.service ?? "gateway",
      );
    }
    await span.end({ statusCode: response.status });
    return json as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if ((error as Error).name === "AbortError") {
      await span.end({ errorType: "timeout" });
      throw new ApiError(504, "UPSTREAM_TIMEOUT", "Request timed out", span.traceId, null, "mobile");
    }
    await span.end({ errorType: "network_error" });
    throw new ApiError(0, "NETWORK_ERROR", "Network request failed", span.traceId, null, "mobile");
  } finally {
    clearTimeout(timeout);
  }
}
