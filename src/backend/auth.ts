// the optional account: email + password, or email + 6-digit code. the app never needs it.
// signed out = the app as it always was. signed in = sync starts (src/backend/sync/runtime.ts).
import { create } from "zustand";
import { supabase, backendEnabled } from "./supabase";
import { tr } from "../i18n";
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

/** user-facing text (in the language in effect) for a supabase auth error */
function describe(error: { message?: string; code?: string; status?: number }): string {
  const code = error.code ?? "";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error.status === 429) return tr("authErr.rate");
  // password flow first: "Invalid login credentials" would otherwise match the code check below
  if (code === "invalid_credentials" || /invalid login credentials/i.test(error.message ?? "")) return "Wrong email or password";
  if (code === "user_already_exists" || code === "email_exists" || /already registered/i.test(error.message ?? "")) return "This email already has an account. Sign in instead.";
  if (code === "weak_password") return "Password is too weak. Use at least 6 characters.";
  if (code === "email_not_confirmed") return "Confirm your email first (check your inbox), then sign in.";
  if (code === "otp_expired" || code === "otp_disabled" || /expired|invalid/i.test(error.message ?? "")) return tr("authErr.code");
  if (code === "email_address_invalid" || code === "validation_failed") return tr("authErr.email");
  if (!error.status || /fetch|network/i.test(error.message ?? "")) return tr("authErr.offline");
  return tr("authErr.generic");
}

export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** emails the 6-digit code. returns null on success, or the message to show */
export async function sendCode(email: string): Promise<string | null> {
  if (!supabase) return tr("authErr.disabled");
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
  return error ? describe(error) : null;
}

/** checks the code. returns null on success (the session is set), or the message to show */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (!supabase) return tr("authErr.disabled");
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: "email" });
  return error ? describe(error) : null;
}

export const MIN_PASSWORD = 6;

/**
 * creates an account with email + password (same Supabase project as Novcept PC).
 * returns null on success, or the message to show. when the project requires email confirmation
 * there is no session yet: `confirm` is true and the caller should say "check your inbox".
 */
export async function signUpWithPassword(
  email: string,
  password: string,
  displayName?: string,
): Promise<{ error: string | null; confirm: boolean }> {
  if (!supabase) return { error: tr("authErr.disabled"), confirm: false };
  const name = displayName?.trim();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: name ? { data: { display_name: name } } : undefined,
  });
  if (error) return { error: describe(error), confirm: false };
  return { error: null, confirm: !data.session };
}

/** signs in with email + password. returns null on success (the session is set), or the message to show */
export async function signInWithPassword(email: string, password: string): Promise<string | null> {
  if (!supabase) return tr("authErr.disabled");
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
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
