import AsyncStorage from "@react-native-async-storage/async-storage";

export const storageKeys = {
  token: "straits.token",
  member: "straits.member",
  trips: "straits.trips",
  apiBaseUrl: "straits.apiBaseUrl",
} as const;

export async function getStoredJson<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setStoredJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}
