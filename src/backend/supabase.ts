// the one supabase client. without EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY the
// backend is off: `backendEnabled` is false, `supabase` is null, and no account ui is shown.
// the anon key is public by design (row level security protects the data); never put the
// service_role key in the app or in git. real values go in `.env.local` (gitignored).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

// expo inlines these only when they are written out like this
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const backendEnabled = Boolean(url && anonKey);

/** the session lives in expo-sqlite's kv store on the phone (the browser uses localStorage by itself) */
function authStorage() {
  if (Platform.OS === "web") return undefined;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-sqlite/kv-store").default as {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
}

export const supabase: SupabaseClient | null =
  backendEnabled && url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: authStorage(),
          autoRefreshToken: true,
          persistSession: true,
          // there are no magic links: the 6-digit code is typed in
          detectSessionInUrl: false,
        },
      })
    : null;
