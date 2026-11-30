import { Platform } from "react-native";

// small, synchronous key-value storage for settings, the library and the queue.
// on the phone: expo-sqlite's kv store (also available in expo go);
// in the browser preview: localStorage.
interface SyncStore {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
}

function createStore(): SyncStore {
  if (Platform.OS === "web") {
    return {
      getItemSync: (key) => globalThis.localStorage?.getItem(`echo.${key}`) ?? null,
      setItemSync: (key, value) => globalThis.localStorage?.setItem(`echo.${key}`, value),
    };
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-sqlite/kv-store").default as SyncStore;
}

const store = createStore();

/** the raw string store, for code that keeps its own serialization (the cloud sync's state) */
export const rawStore = {
  get: (key: string): string | null => {
    try {
      return store.getItemSync(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string): void => {
    try {
      store.setItemSync(key, value);
    } catch {
      // storage full or unavailable
    }
  },
};

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    store.setItemSync(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable: the app keeps working from memory
  }
}
