// the optional account: email + 6-digit code, no password. the app never needs it.
// signed out = the app as it always was. signed in = sync starts (src/backend/sync/runtime.ts).
import { create } from "zustand";
import { supabase, backendEnabled } from "./supabase";
import { clearLocalData } from "./sync/local";
import { endSync, startSync } from "./sync/runtime";

interface AuthState {
  /** the stored session has been read (the account row waits for it) */
  ready: boolean;
  userId: string | null;
  email: string | null;
}

export const useAuth = create<AuthState>(() => ({ ready: !backendEnabled, userId: null, email: null }));

let started = false;

/** reads the stored session and follows sign-in / sign-out. safe to call more than once. */
export function initAuth() {
  if (started || !supabase) return;
  started = true;
  supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    const was = useAuth.getState().userId;
    useAuth.setState({ ready: true, userId: user?.id ?? null, email: user?.email ?? null });
    // never call supabase from inside this callback (its auth lock): hop out first
    if (user && user.id !== was) setTimeout(() => startSync(user.id), 0);
  });
  void supabase.auth.getSession().then(({ data }) => {
    if (!useAuth.getState().ready) useAuth.setState({ ready: true, userId: data.session?.user.id ?? null, email: data.session?.user.email ?? null });
  });
}

/** user-facing (Azerbaijani) text for a supabase auth error */
function describe(error: { message?: string; code?: string; status?: number }): string {
  const code = error.code ?? "";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error.status === 429) return "Bir az sonra yenidən cəhd et";
  if (code === "otp_expired" || code === "otp_disabled" || /expired|invalid/i.test(error.message ?? "")) return "Kod yanlışdır və ya vaxtı bitib";
  if (code === "email_address_invalid" || code === "validation_failed") return "E-poçt düzgün deyil";
  if (!error.status || /fetch|network/i.test(error.message ?? "")) return "İnternet yoxdur";
  return "Alınmadı, yenidən cəhd et";
}

export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** emails the 6-digit code. returns null on success, or the message to show */
export async function sendCode(email: string): Promise<string | null> {
  if (!supabase) return "Hesab söndürülüb";
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
  return error ? describe(error) : null;
}

/** checks the code. returns null on success (the session is set), or the message to show */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (!supabase) return "Hesab söndürülüb";
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: "email" });
  return error ? describe(error) : null;
}

/** `keepLocal`: leave the likes, playlists and plays on this phone. otherwise they are removed too. */
export async function signOut(keepLocal: boolean) {
  if (!supabase) return;
  await endSync();
  if (!keepLocal) clearLocalData();
  await supabase.auth.signOut();
  useAuth.setState({ userId: null, email: null });
}
