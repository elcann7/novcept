// Fast synchronous/async KV storage using expo-sqlite/kv-store on iOS/Android, localStorage on Web.
import { Platform } from "react-native";

interface SyncKV {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
  removeItemSync(key: string): void;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let kv: SyncKV | null = null;

function getNativeKv(): SyncKV | null {
  if (Platform.OS === "web") return null;
  if (!kv) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      kv = require("expo-sqlite/kv-store").default as SyncKV;
    } catch {
      kv = null;
    }
  }
  return kv;
}

export function getStringSync(key: string): string | null {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    }
    return getNativeKv()?.getItemSync(key) ?? null;
  } catch {
    return null;
  }
}

export function setStringSync(key: string, value: string): void {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
      return;
    }
    getNativeKv()?.setItemSync(key, value);
  } catch {
    // ignore storage errors
  }
}

export function setStringAsync(key: string, value: string): void {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
      return;
    }
    void getNativeKv()?.setItem(key, value).catch(() => {});
  } catch {
    // ignore storage errors
  }
}

export function removeKeySync(key: string): void {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.removeItem(key);
      return;
    }
    getNativeKv()?.removeItemSync(key);
  } catch {
    // ignore
  }
}

/** Async adapter for Supabase Auth session persistence */
export const supabaseAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === "web") {
        return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      }
      return (await getNativeKv()?.getItem(key)) ?? null;
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === "web") {
        if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
        return;
      }
      await getNativeKv()?.setItem(key, value);
    } catch {
      // ignore
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      if (Platform.OS === "web") {
        if (typeof localStorage !== "undefined") localStorage.removeItem(key);
        return;
      }
      await getNativeKv()?.removeItem(key);
    } catch {
      // ignore
    }
  },
};
