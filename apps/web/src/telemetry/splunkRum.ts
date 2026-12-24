import { getRuntimeConfig } from "../config/runtimeConfig";

let initialized = false;

export async function initSplunkRum(): Promise<void> {
  if (initialized) return;
  const config = getRuntimeConfig();
  if (!config.rum.enabled || !config.rum.realm || !config.rum.rumAccessToken) {
    return;
  }
  try {
    const rumModule: any = await import("@splunk/otel-web");
    const SplunkRum = rumModule?.SplunkRum;
    if (!SplunkRum?.init) return;
    SplunkRum.init({
      realm: config.rum.realm,
      rumAccessToken: config.rum.rumAccessToken,
      applicationName: config.rum.applicationName,
      deploymentEnvironment: config.deploymentEnvironment,
      version: config.serviceVersion,
      ignoreUrls: [/\/otlp\//]
    });
    initialized = true;
  } catch (error) {
    // RUM must not block app startup.
    // eslint-disable-next-line no-console
    console.warn("Splunk RUM initialization failed", error);
  }
}
