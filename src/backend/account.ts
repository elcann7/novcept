// what the account ui needs: is there a backend at all, who is signed in, and the sign-out question
import { Alert, Platform } from "react-native";
import { router } from "expo-router";
import { backendEnabled } from "./supabase";
import { signOut, useAuth } from "./auth";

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
    if (!globalThis.confirm?.("Çıxış edilsin?")) return;
    const wipe = globalThis.confirm?.("Bu cihazdakı kitabxana da silinsin?");
    void signOut(!wipe);
    return;
  }
  Alert.alert("Çıxış", "Bu telefondakı məlumat qalsın?", [
    { text: "Qalsın", onPress: () => void signOut(true) },
    { text: "Sil", style: "destructive", onPress: () => void signOut(false) },
    { text: "Ləğv et", style: "cancel" },
  ]);
}
