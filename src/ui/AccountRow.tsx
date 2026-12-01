import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { confirmSignOut, openSignIn, useAccount } from "../backend/account";
import { Icon } from "./components";
import { colors, fontSize, radius, space } from "./theme";

/** the optional account, one quiet row. nothing is shown when the app has no backend. */
export function AccountRow() {
  const { enabled, ready, signedIn, email } = useAccount();
  if (!enabled || !ready) return null;
  return (
    <View style={styles.box}>
      {signedIn ? (
        <View style={styles.row}>
          <Text style={styles.email} numberOfLines={1}>
            {email}
          </Text>
          <Pressable onPress={confirmSignOut} hitSlop={10} accessibilityRole="button">
            <Text style={styles.out}>Çıxış</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={openSignIn} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.elevated }]}>
          <Icon name="person-outline" size={18} color={colors.secondary} />
          <Text style={styles.label}>Hesaba daxil ol</Text>
          <Icon name="chevron-forward" size={18} color={colors.tertiary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: space(4), marginTop: space(2), marginBottom: space(3), borderRadius: radius.lg, backgroundColor: colors.surface, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 48, paddingHorizontal: space(4), paddingVertical: space(3) },
  label: { flex: 1, color: colors.text, fontSize: fontSize.md, letterSpacing: -0.2 },
  email: { flex: 1, color: colors.secondary, fontSize: fontSize.body },
  out: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
});
