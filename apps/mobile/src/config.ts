import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { storageKeys } from "./lib/storage";

export interface RuntimeConfig {
  apiBaseUrl: string;
  otlpTracesUrl: string;
  deploymentEnvironment: string;
}

function platformDefaultApiBaseUrl(): string {
  if (Platform.OS === "android") {
    return "http://10.0.2.2:8080/api";
  }
  return "http://localhost:8080/api";
}

function deriveOtlpUrl(apiBaseUrl: string): string {
  if (!apiBaseUrl) {
    return "off";
  }
  if (apiBaseUrl.endsWith("/api")) {
    return `${apiBaseUrl.slice(0, -4)}/otlp/v1/traces`;
  }
  return `${apiBaseUrl.replace(/\/$/, "")}/otlp/v1/traces`;
}

export async function resolveApiBaseUrl(): Promise<string> {
  const override = await AsyncStorage.getItem(storageKeys.apiBaseUrl);
  if (override) {
    return override;
  }
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL;
  }
  return platformDefaultApiBaseUrl();
}

export async function resolveOtlpTracesUrl(apiBaseUrl: string): Promise<string> {
  if (process.env.EXPO_PUBLIC_OTLP_TRACES_URL) {
    return process.env.EXPO_PUBLIC_OTLP_TRACES_URL;
  }
  return deriveOtlpUrl(apiBaseUrl);
}

export async function resolveRuntimeConfig(): Promise<RuntimeConfig> {
  const apiBaseUrl = await resolveApiBaseUrl();
  const otlpTracesUrl = await resolveOtlpTracesUrl(apiBaseUrl);
  return {
    apiBaseUrl,
    otlpTracesUrl,
    deploymentEnvironment: process.env.EXPO_PUBLIC_DEPLOYMENT_ENVIRONMENT ?? "non-prod",
  };
}

export async function setApiBaseUrlOverride(value: string): Promise<void> {
  await AsyncStorage.setItem(storageKeys.apiBaseUrl, value);
}
