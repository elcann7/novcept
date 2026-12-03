import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { Logo } from "../ui/Logo";
import { Icon } from "../ui/components";
import { Avatar } from "../ui/Avatar";
import { Press } from "../ui/Press";
import { colors, space, whiteAlpha } from "../ui/theme";
import { useT } from "../i18n";

const HAIRLINE = whiteAlpha(0.08);

// Novcept-PC's top bar on a phone: the [N] Novcept wordmark on the left,
// settings and the profile squircle on the right. nothing else.
export function HomeHeader() {
  const t = useT();
  return (
    <View style={styles.top}>
      <View style={styles.brand}>
        <View style={styles.mark}>
          <Logo size={18} />
        </View>
        <Text style={styles.brandName}>Novcept</Text>
      </View>
      <View style={styles.right}>
        <Press
          scale="button"
          haptic="select"
          onPress={() => router.push("/settings")}
          accessibilityLabel={t("settings.title")}
          baseColor={colors.surface}
          hoverColor={colors.elevated}
          style={styles.iconButton}
        >
          <Icon name="settings-outline" size={20} />
        </Press>
        <Press scale="button" haptic="select" hitSlop={6} onPress={() => router.push("/profile")} accessibilityLabel={t("menu.profile")}>
          <Avatar size={36} />
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(4) },
  brand: { flexDirection: "row", alignItems: "center", gap: space(2.5) },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: HAIRLINE,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: { fontSize: 20, fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  right: { flexDirection: "row", alignItems: "center", gap: space(2.5) },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: HAIRLINE,
    alignItems: "center",
    justifyContent: "center",
  },
});
