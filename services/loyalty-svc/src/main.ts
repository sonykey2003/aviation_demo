import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { config } from "./config";
import { logger } from "./logger";
import { AppErrorFilter } from "./common/error.filter";
import { checkStartupCrashloop } from "./chaos/chaos.service";

async function bootstrap(): Promise<void> {
  await checkStartupCrashloop();

  const app = await NestFactory.create(AppModule, { logger: false });
  app.useLogger({
    log: (msg: string) => logger.info(msg),
    error: (msg: string, stack?: string) => logger.error({ "error.stack": stack }, msg),
    warn: (msg: string) => logger.warn(msg),
    debug: (msg: string) => logger.debug(msg),
    verbose: (msg: string) => logger.debug(msg)
  });
  app.useGlobalFilters(new AppErrorFilter());
  await app.listen(config.port, "0.0.0.0");
  logger.info({ port: config.port }, "loyalty-svc started");
}

void bootstrap().catch((error: unknown) => {
  logger.error({ err: error }, "failed to start loyalty-svc");
  process.exit(1);
});
