import { Pressable } from "react-native";
import { router } from "expo-router";
import { Avatar } from "./Avatar";

// spotify's round profile button at the top left of every tab: opens the side menu (profile first)
export function ProfileButton({ size = 34 }: { size?: number }) {
  return (
    <Pressable accessibilityLabel="Profile" onPress={() => router.push("/menu")} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <Avatar size={size} />
    </Pressable>
  );
}
