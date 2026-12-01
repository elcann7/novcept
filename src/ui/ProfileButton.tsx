import { router } from "expo-router";
import { Avatar } from "./Avatar";
import { Press } from "./Press";

// spotify's round profile button at the top left of every tab: opens the side menu (profile first)
export function ProfileButton({ size = 34 }: { size?: number }) {
  return (
    <Press scale="button" haptic="select" accessibilityLabel="Profil" hitSlop={6} onPress={() => router.push("/menu")}>
      <Avatar size={size} />
    </Press>
  );
}
