import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { confirmSignOut, openSignIn, useAccount } from "../backend/account";
import { Icon } from "./components";
import { Press } from "./Press";
import { colors, radius, space, type, whiteAlpha } from "./theme";
import { useT } from "../i18n";

/** the optional account, one quiet row. nothing is shown when the app has no backend. */
export function AccountRow() {
  const t = useT();
  const { enabled, ready, signedIn, email } = useAccount();
  if (!enabled || !ready) return null;
  return (
    <View style={styles.box}>
      {signedIn ? (
        <View style={styles.row}>
          <Text style={styles.email} numberOfLines={1}>
            {email}
          </Text>
          <Press scale="button" onPress={confirmSignOut} hitSlop={10}>
            {({ hovered }) => <Text style={[styles.out, hovered && { textDecorationLine: "underline" }]}>{t("settings.signOut")}</Text>}
          </Press>
        </View>
      ) : (
        <Press scale="row" haptic="select" onPress={openSignIn} baseColor={colors.surface} hoverColor={whiteAlpha(0.06)} style={styles.row}>
          <Icon name="person-outline" size={18} color={colors.secondary} />
          <Text style={styles.label}>{t("settings.signIn")}</Text>
          <Icon name="chevron-forward" size={18} color={colors.tertiary} />
        </Press>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: space(4), marginTop: space(2), marginBottom: space(3), borderRadius: radius.lg, backgroundColor: colors.surface, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 48, paddingHorizontal: space(4), paddingVertical: space(3) },
  label: { ...type.body, flex: 1, fontSize: 16 },
  email: { ...type.body, flex: 1, color: colors.secondary },
  out: { ...type.bodyStrong },
});
