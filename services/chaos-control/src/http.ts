import { isSpanContextValid, trace } from "@opentelemetry/api";
import { FastifyReply, FastifyRequest } from "fastify";
import { config } from "./config";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, unknown> | null;
  public readonly chaos: string | null;

  public constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> | null = null,
    chaos: string | null = null
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.chaos = chaos;
  }
}

export function currentTrace(): { traceId: string; spanId: string } {
  const context = trace.getActiveSpan()?.spanContext();
  if (!context || !isSpanContextValid(context)) {
    return { traceId: "", spanId: "" };
  }
  return { traceId: context.traceId, spanId: context.spanId };
}

export function serverTiming(traceId: string, spanId: string): string {
  if (!traceId || !spanId) {
    return 'traceparent;desc=""';
  }
  return `traceparent;desc="00-${traceId}-${spanId}-01"`;
}

export function writeHeaders(
  request: FastifyRequest & { chaosScenario?: string | null },
  reply: FastifyReply
): void {
  const { traceId, spanId } = currentTrace();
  reply.header("X-Service-Name", config.serviceName);
  reply.header("X-Trace-Id", traceId);
  reply.header("Server-Timing", serverTiming(traceId, spanId));
  if (request.chaosScenario) {
    reply.header("X-Chaos-Scenario", request.chaosScenario);
  }
}

export function sendError(
  request: FastifyRequest & { chaosScenario?: string | null },
  reply: FastifyReply,
  error: ApiError
): void {
  const { traceId } = currentTrace();
  writeHeaders(request, reply);
  reply.status(error.status).send({
    error: {
      code: error.code,
      message: error.message,
      status: error.status,
      traceId,
      service: config.serviceName,
      chaos: error.chaos ?? request.chaosScenario ?? null,
      details: error.details
    }
  });
}
