import { createMMKV } from "react-native-mmkv";

// small, synchronous key-value storage for settings, the library and the queue
export const storage = createMMKV({ id: "seda" });

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = storage.getString(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    storage.set(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable: the app keeps working from memory
  }
}
