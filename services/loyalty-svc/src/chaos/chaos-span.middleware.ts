import { Injectable, NestMiddleware } from "@nestjs/common";
import { Request } from "express";
import { trace } from "@opentelemetry/api";
import { ChaosService } from "./chaos.service";

type ChaosAwareRequest = Request & { chaosScenario?: string | null };

function toSnakeCase(value: string): string {
  return value
    .replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`)
    .replace(/[^a-z0-9_]/gi, "_");
}

@Injectable()
export class ChaosSpanMiddleware implements NestMiddleware {
  public constructor(private readonly chaosService: ChaosService) {}

  public use(req: ChaosAwareRequest, _res: unknown, next: () => void): void {
    const activeFaults = this.chaosService.activeFaults();
    if (activeFaults.length > 0) {
      req.chaosScenario = activeFaults[0].scenario;
      const span = trace.getActiveSpan();
      if (span) {
        for (const fault of activeFaults) {
          span.setAttribute("chaos.scenario", fault.scenario);
          span.setAttribute("chaos.injected", true);
          span.setAttribute("chaos.fault", fault.flagKey);
          for (const [name, value] of Object.entries(fault.params)) {
            if (
              typeof value === "string" ||
              typeof value === "number" ||
              typeof value === "boolean"
            ) {
              span.setAttribute(`chaos.param.${toSnakeCase(name)}`, value);
            }
          }
        }
      }
    } else {
      req.chaosScenario = null;
    }

    next();
  }
}
