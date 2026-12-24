import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { resolveApiBaseUrl, resolveOtlpTracesUrl } from "../config";
import { storageKeys } from "../lib/storage";

describe("config resolution", () => {
  afterEach(async () => {
    await AsyncStorage.removeItem(storageKeys.apiBaseUrl);
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    delete process.env.EXPO_PUBLIC_OTLP_TRACES_URL;
  });

  it("uses override before env and platform default", async () => {
    await AsyncStorage.setItem(storageKeys.apiBaseUrl, "http://override.local/api");
    process.env.EXPO_PUBLIC_API_BASE_URL = "http://env.local/api";
    await expect(resolveApiBaseUrl()).resolves.toBe("http://override.local/api");
  });

  it("uses env when override is missing", async () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = "http://env.local/api";
    await expect(resolveApiBaseUrl()).resolves.toBe("http://env.local/api");
  });

  it("uses platform default when no override/env", async () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    await AsyncStorage.removeItem(storageKeys.apiBaseUrl);
    const expected = Platform.OS === "android" ? "http://10.0.2.2:8080/api" : "http://localhost:8080/api";
    await expect(resolveApiBaseUrl()).resolves.toBe(expected);
  });

  it("derives OTLP URL from /api base URL", async () => {
    await expect(resolveOtlpTracesUrl("http://10.0.2.2:8080/api")).resolves.toBe(
      "http://10.0.2.2:8080/otlp/v1/traces",
    );
  });

  it("respects off and explicit env overrides for OTLP URL", async () => {
    process.env.EXPO_PUBLIC_OTLP_TRACES_URL = "off";
    await expect(resolveOtlpTracesUrl("http://10.0.2.2:8080/api")).resolves.toBe("off");
    process.env.EXPO_PUBLIC_OTLP_TRACES_URL = "https://otel.example.com/v1/traces";
    await expect(resolveOtlpTracesUrl("http://10.0.2.2:8080/api")).resolves.toBe(
      "https://otel.example.com/v1/traces",
    );
  });
});
