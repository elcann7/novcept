import { router } from "expo-router";
import { Avatar } from "./Avatar";
import { Press } from "./Press";
import { useT } from "../i18n";

// spotify's round profile button at the top left of every tab: opens the side menu (profile first)
export function ProfileButton({ size = 34 }: { size?: number }) {
  const t = useT();
  return (
    <Press scale="button" haptic="select" accessibilityLabel={t("menu.profile")} hitSlop={6} onPress={() => router.push("/menu")}>
      <Avatar size={size} />
    </Press>
  );
}
