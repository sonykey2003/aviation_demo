export interface RuntimeConfig {
  apiBaseUrl: string;
  otlpTracesUrl: string;
  deploymentEnvironment: string;
  serviceVersion: string;
  rum: {
    enabled: boolean;
    realm: string;
    rumAccessToken: string;
    applicationName: string;
  };
  chaosLabEnabled: boolean;
}

declare global {
  interface Window {
    __STRAITS_CONFIG__?: Partial<RuntimeConfig>;
  }
}

const defaults: RuntimeConfig = {
  apiBaseUrl: "/api",
  otlpTracesUrl: "/otlp/v1/traces",
  deploymentEnvironment: "non-prod",
  serviceVersion: "1.0.0",
  rum: {
    enabled: false,
    realm: "",
    rumAccessToken: "",
    applicationName: "straits-air-web"
  },
  chaosLabEnabled: true
};

let cached: RuntimeConfig | null = null;

export function getRuntimeConfig(): RuntimeConfig {
  if (cached) {
    return cached;
  }
  const source = window.__STRAITS_CONFIG__ ?? {};
  cached = {
    apiBaseUrl: source.apiBaseUrl ?? defaults.apiBaseUrl,
    otlpTracesUrl: source.otlpTracesUrl ?? defaults.otlpTracesUrl,
    deploymentEnvironment: source.deploymentEnvironment ?? defaults.deploymentEnvironment,
    serviceVersion: source.serviceVersion ?? defaults.serviceVersion,
    rum: {
      enabled: source.rum?.enabled ?? defaults.rum.enabled,
      realm: source.rum?.realm ?? defaults.rum.realm,
      rumAccessToken: source.rum?.rumAccessToken ?? defaults.rum.rumAccessToken,
      applicationName: source.rum?.applicationName ?? defaults.rum.applicationName
    },
    chaosLabEnabled: source.chaosLabEnabled ?? defaults.chaosLabEnabled
  };
  return cached;
}

export function resetRuntimeConfigForTests(): void {
  cached = null;
}
