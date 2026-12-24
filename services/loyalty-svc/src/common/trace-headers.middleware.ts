import { Injectable, NestMiddleware } from "@nestjs/common";
import { Request, Response } from "express";
import { currentTrace, serverTiming } from "./trace";
import { config } from "../config";

type ChaosAwareRequest = Request & { chaosScenario?: string | null };

@Injectable()
export class TraceHeadersMiddleware implements NestMiddleware {
  public use(req: ChaosAwareRequest, res: Response, next: () => void): void {
    const { traceId, spanId } = currentTrace();
    res.setHeader("X-Service-Name", config.serviceName);
    res.setHeader("X-Trace-Id", traceId);
    res.setHeader("Server-Timing", serverTiming(traceId, spanId));
    if (req.chaosScenario) {
      res.setHeader("X-Chaos-Scenario", req.chaosScenario);
    }
    next();
  }
}
