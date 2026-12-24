import pino from "pino";
import { config } from "./config";

export const logger = pino({
  level: config.logLevel,
  messageKey: "message",
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (label) => ({ level: label.toUpperCase() })
  },
  base: {
    service: config.serviceName,
    version: config.serviceVersion,
    environment: config.deploymentEnvironment
  }
});
