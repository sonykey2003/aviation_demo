import { Controller, Get } from "@nestjs/common";
import { config } from "../config";
import { DbService } from "../db/db.service";
import { ChaosService } from "../chaos/chaos.service";

const startedAt = Date.now();

@Controller()
export class HealthController {
  public constructor(
    private readonly db: DbService,
    private readonly chaos: ChaosService
  ) {}

  @Get("healthz")
  public async healthz(): Promise<Record<string, unknown>> {
    const dbOk = await this.db.ping();
    const rssMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
    return {
      service: config.serviceName,
      version: config.serviceVersion,
      status: dbOk ? "ok" : "degraded",
      environment: config.deploymentEnvironment,
      activeFaults: this.chaos.activeFaultIds(),
      time: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      details: { db: dbOk ? "ok" : "degraded", rssMb }
    };
  }
}
