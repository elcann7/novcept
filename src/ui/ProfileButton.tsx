import { Pressable, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { colors } from "./theme";
import { useSettings } from "../store/settings";

// spotify's round profile button at the top left of every tab: opens the side menu
export function ProfileButton({ size = 34 }: { size?: number }) {
  const name = useSettings((state) => state.displayName);
  return (
    <Pressable
      accessibilityLabel="Profile"
      onPress={() => router.push("/menu")}
      style={({ pressed }) => [styles.root, { width: size, height: size, borderRadius: size / 2 }, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.letter, { fontSize: size * 0.44 }]}>{(name.trim()[0] ?? "E").toUpperCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  letter: { color: colors.text, fontWeight: "700" },
});
