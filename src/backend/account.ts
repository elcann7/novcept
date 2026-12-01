// what the account ui needs: is there a backend at all, who is signed in, and the sign-out question
import { Alert, Platform } from "react-native";
import { router } from "expo-router";
import { backendEnabled } from "./supabase";
import { signOut, useAuth } from "./auth";
import { tr } from "../i18n";

export function useAccount() {
  const ready = useAuth((state) => state.ready);
  const email = useAuth((state) => state.email);
  const userId = useAuth((state) => state.userId);
  return { enabled: backendEnabled, ready, signedIn: Boolean(userId), email };
}

export const openSignIn = () => router.push("/account/sign-in" as never);

/** sign out; the question is only whether this phone keeps the library */
export function confirmSignOut() {
  if (Platform.OS === "web") {
    if (!globalThis.confirm?.(tr("account.signOutAsk"))) return;
    const wipe = globalThis.confirm?.(tr("account.wipeAsk"));
    void signOut(!wipe);
    return;
  }
  Alert.alert(tr("settings.signOut"), tr("account.keepData"), [
    { text: tr("account.keep"), onPress: () => void signOut(true) },
    { text: tr("common.delete"), style: "destructive", onPress: () => void signOut(false) },
    { text: tr("common.cancel"), style: "cancel" },
  ]);
}
