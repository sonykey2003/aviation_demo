import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import { Request, Response } from "express";
import { ApiError } from "./api-error";
import { config } from "../config";
import { currentTrace, serverTiming } from "./trace";

type ChaosAwareRequest = Request & { chaosScenario?: string | null };

function isHttpException(error: unknown): error is HttpException {
  return error instanceof HttpException;
}

function codeForStatus(status: number): string {
  switch (status) {
    case 400:
      return "VALIDATION_ERROR";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 405:
      return "METHOD_NOT_ALLOWED";
    default:
      return status >= 500 ? "INTERNAL_ERROR" : "VALIDATION_ERROR";
  }
}

@Catch()
export class AppErrorFilter implements ExceptionFilter {
  public catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<ChaosAwareRequest>();
    const res = ctx.getResponse<Response>();
    const { traceId, spanId } = currentTrace();

    let status = 500;
    let code = "INTERNAL_ERROR";
    let message = "An unexpected error occurred";
    let details: Record<string, unknown> | null = null;
    let chaos: string | null = req.chaosScenario ?? null;

    if (exception instanceof ApiError) {
      status = exception.status;
      code = exception.code;
      message = exception.message;
      details = exception.details;
      chaos = exception.chaos ?? chaos;
    } else if (isHttpException(exception)) {
      status = exception.getStatus();
      code = codeForStatus(status);
      message = typeof exception.message === "string" ? exception.message : "Request failed";
    }

    res.setHeader("X-Service-Name", config.serviceName);
    res.setHeader("X-Trace-Id", traceId);
    res.setHeader("Server-Timing", serverTiming(traceId, spanId));
    if (chaos) {
      res.setHeader("X-Chaos-Scenario", chaos);
    }

    res.status(status).json({
      error: {
        code,
        message,
        status,
        traceId,
        service: config.serviceName,
        chaos,
        details
      }
    });
  }
}
