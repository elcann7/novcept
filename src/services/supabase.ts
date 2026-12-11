// novcept.com Account Layer for Mobile (Expo Go + iOS IPA).
// Connects to the EXACT same Supabase project as Novcept-PC.
// Supports Email+Password, Create Account, Email 6-digit OTP, and Google / Discord OAuth via WebBrowser.
import { createClient, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { AuthProvider, AuthUser } from "../types/music";
import { getStringSync, setStringAsync, supabaseAuthStorage } from "./storage";

WebBrowser.maybeCompleteAuthSession();

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const backendEnabled = Boolean(url && anonKey);

export const supabase: SupabaseClient | null =
  backendEnabled && url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: supabaseAuthStorage,
          flowType: "pkce",
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export interface AuthResult {
  error: string | null;
}

const OK: AuthResult = { error: null };
const fail = (error: string): AuthResult => ({ error });

function describe(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  const code = error.code ?? "";
  const msg = error.message ?? "";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error.status === 429) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (code === "otp_expired" || /expired|invalid.*(token|code)|token.*invalid/i.test(msg)) {
    return "That code is wrong or has expired. Request a new one.";
  }
  if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) {
    return "Incorrect email or password.";
  }
  if (code === "email_not_confirmed" || /email not confirmed/i.test(msg)) {
    return "Confirm your email first — check your inbox for the link.";
  }
  if (code === "user_already_exists" || code === "email_exists" || /already (registered|exists)/i.test(msg)) {
    return "An account with this email already exists. Try signing in.";
  }
  if (code === "weak_password" || /password.*(at least|short|weak)/i.test(msg)) {
    return "Choose a stronger password (at least 8 characters).";
  }
  if (code === "provider_disabled" || /provider.*(not enabled|disabled)|unsupported provider/i.test(msg)) {
    return "This sign-in method isn't enabled in Supabase yet.";
  }
  if (code === "manual_linking_disabled" || /manual linking/i.test(msg)) {
    return "Linking accounts isn't enabled in Supabase yet (enable Manual Linking).";
  }
  if (code === "email_address_invalid" || /invalid.*email/i.test(msg)) {
    return "Enter a valid email address.";
  }
  if (!error.status && /fetch|network|failed/i.test(msg)) {
    return "You're offline. Check your connection and try again.";
  }
  return msg || "Something went wrong. Please try again.";
}

export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
export const validUsername = (raw: string) => /^[a-z0-9_.]{3,24}$/.test(raw.trim().replace(/^@+/, "").toLowerCase());

const HANDLE_CACHE_KEY = "novcept.handle_emails";

function loadHandleCache(): Record<string, string> {
  try {
    const raw = getStringSync(HANDLE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function rememberHandleEmail(handle: string | undefined, email: string | undefined) {
  if (!handle || !email || !validEmail(email)) return;
  const clean = handle.trim().replace(/^@+/, "").toLowerCase();
  if (!validUsername(clean)) return;
  try {
    const map = loadHandleCache();
    map[clean] = email.trim().toLowerCase();
    setStringAsync(HANDLE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

async function resolveIdentifierToEmail(input: string): Promise<{ email?: string; error?: string }> {
  const trimmed = input.trim();
  if (!trimmed) return { error: "Enter your username or Gmail / email." };
  if (validEmail(trimmed)) return { email: trimmed.toLowerCase() };

  const clean = trimmed.replace(/^@+/, "").toLowerCase();
  if (!validUsername(clean)) return { error: "Enter a valid username or email address." };

  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("resolve_login_email", { p_handle: clean });
      if (!error && typeof data === "string" && validEmail(data)) {
        rememberHandleEmail(clean, data);
        return { email: data.trim().toLowerCase() };
      }
    } catch {
      // RPC optional
    }
  }

  const cached = loadHandleCache()[clean];
  if (cached && validEmail(cached)) return { email: cached };

  return { email: `${clean}@gmail.com` };
}

export function userFromSupabase(user: User | null | undefined): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  return {
    id: user.id,
    email: user.email || undefined,
    name: str(meta.full_name) || str(meta.name) || str(meta.user_name) || str(meta.preferred_username),
    avatarUrl: str(meta.avatar_url) || str(meta.picture),
  };
}

export function providersFromSupabase(user: User | null | undefined): AuthProvider[] {
  if (!user) return [];
  const raw = new Set<string>();
  for (const i of user.identities || []) raw.add(i.provider);
  const meta = user.app_metadata as { providers?: string[]; provider?: string } | undefined;
  for (const p of meta?.providers || []) raw.add(p);
  if (meta?.provider) raw.add(meta.provider);
  return (["google", "discord", "email"] as AuthProvider[]).filter((p) => raw.has(p));
}

async function oauth(provider: "google" | "discord"): Promise<AuthResult> {
  if (!supabase) return fail("Sign-in is unavailable offline.");
  const redirectTo = Linking.createURL("auth/callback");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return fail(describe(error));

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== "success" || !res.url) {
    return res.type === "cancel" || res.type === "dismiss" ? OK : fail("Sign-in was not completed.");
  }

  // Parse ?code= or #access_token=
  try {
    const parsedUrl = new URL(res.url);
    const code = parsedUrl.searchParams.get("code");
    if (code) {
      const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
      return exErr ? fail(describe(exErr)) : OK;
    }
    const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ""));
    const access_token = hashParams.get("access_token");
    const refresh_token = hashParams.get("refresh_token");
    if (access_token && refresh_token) {
      const { error: setErr } = await supabase.auth.setSession({ access_token, refresh_token });
      return setErr ? fail(describe(setErr)) : OK;
    }
    const errText = parsedUrl.searchParams.get("error_description") || hashParams.get("error_description");
    if (errText) return fail(errText);
  } catch {
    return fail("Could not finish sign-in callback.");
  }
  return OK;
}

export const signInWithGoogle = () => oauth("google");
export const signInWithDiscord = () => oauth("discord");

export async function signInWithPassword(identifier: string, password: string): Promise<AuthResult> {
  if (!supabase) return fail("Sign-in is unavailable offline.");
  if (!password) return fail("Enter your password.");
  const resolved = await resolveIdentifierToEmail(identifier);
  if (!resolved.email) return fail(resolved.error || "Enter a valid username or email address.");
  const { data, error } = await supabase.auth.signInWithPassword({ email: resolved.email, password });
  if (error) {
    if (!validEmail(identifier)) {
      return fail("Username or password incorrect — try your Gmail/email if this is a new device.");
    }
    return fail(describe(error));
  }
  if (data.user?.email) {
    const clean = identifier.trim().replace(/^@+/, "").toLowerCase();
    if (!validEmail(identifier) && validUsername(clean)) rememberHandleEmail(clean, data.user.email);
  }
  return OK;
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName: string,
  username?: string,
): Promise<{ error: string | null; signedIn: boolean }> {
  if (!supabase) return { error: "Sign-in is unavailable offline.", signedIn: false };
  if (!validEmail(email)) return { error: "Enter a valid Gmail / email address.", signedIn: false };
  if (password.length < 8) return { error: "Choose a stronger password (at least 8 characters).", signedIn: false };
  const name = displayName.trim();
  const cleanHandle = (username || "").trim().replace(/^@+/, "").toLowerCase();
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        ...(name ? { full_name: name, name } : {}),
        ...(cleanHandle && validUsername(cleanHandle) ? { user_name: cleanHandle, preferred_username: cleanHandle } : {}),
      },
    },
  });
  if (error) return { error: describe(error), signedIn: false };
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: "An account with this email already exists. Try signing in.", signedIn: false };
  }
  if (cleanHandle && validUsername(cleanHandle)) rememberHandleEmail(cleanHandle, cleanEmail);
  return { error: null, signedIn: Boolean(data.session) };
}

export async function sendEmailOtp(identifier: string): Promise<AuthResult> {
  if (!supabase) return fail("Sign-in is unavailable offline.");
  const resolved = await resolveIdentifierToEmail(identifier);
  if (!resolved.email) return fail(resolved.error || "Enter a valid username or email address.");
  const { error } = await supabase.auth.signInWithOtp({
    email: resolved.email,
    options: { shouldCreateUser: true },
  });
  return error ? fail(describe(error)) : OK;
}

export async function verifyEmailOtp(identifier: string, code: string): Promise<AuthResult> {
  if (!supabase) return fail("Sign-in is unavailable offline.");
  const resolved = await resolveIdentifierToEmail(identifier);
  if (!resolved.email) return fail(resolved.error || "Enter a valid username or email address.");
  const token = code.replace(/\s+/g, "");
  if (!/^\d{6,8}$/.test(token)) return fail("Enter the 6-digit code from your email.");
  const { error } = await supabase.auth.verifyOtp({ email: resolved.email, token, type: "email" });
  return error ? fail(describe(error)) : OK;
}

export async function signOut(): Promise<AuthResult> {
  if (!supabase) return OK;
  const { error } = await supabase.auth.signOut();
  return error ? fail(describe(error)) : OK;
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session;
  } catch {
    return null;
  }
}

export function onAuthChange(cb: (session: Session | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session));
  return () => data.subscription.unsubscribe();
}
