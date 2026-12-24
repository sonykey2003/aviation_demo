import { config } from "./config";
import pino from "pino";

export const loggerOptions = {
  level: process.env.LOG_LEVEL ?? "info",
  messageKey: "message",
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (label: string) => ({ level: label.toUpperCase() })
  },
  base: {
    service: config.serviceName,
    version: config.serviceVersion,
    environment: config.deploymentEnvironment
  }
} as const;

export const logger = pino(loggerOptions);
