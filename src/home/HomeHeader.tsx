import { ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { Logo } from "../ui/Logo";
import { Icon } from "../ui/components";
import { ProfileButton } from "../ui/ProfileButton";
import { Press } from "../ui/Press";
import { colors, space, type, whiteAlpha } from "../ui/theme";
import { useT, type Key } from "../i18n";

export type HomeFilter = "all" | "songs" | "mixes" | "playlists";

const CHIPS: [HomeFilter, Key][] = [
  ["all", "common.all"],
  ["songs", "common.songsTitle"],
  ["mixes", "common.mixes"],
  ["playlists", "common.playlists"],
];

const HAIRLINE = whiteAlpha(0.08);

// Quiet Obsidian top bar: the Novcept mark on the left, settings + profile on the right,
// then squircle filter chips
export function HomeHeader({ value, onChange }: { value: HomeFilter; onChange: (filter: HomeFilter) => void }) {
  const t = useT();
  return (
    <View>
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
          <ProfileButton size={36} />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {CHIPS.map(([id, labelKey]) => {
          const active = id === value;
          return (
            <Press
              key={id}
              scale="button"
              haptic="select"
              onPress={() => onChange(id)}
              accessibilityState={{ selected: active }}
              baseColor={active ? colors.accent : colors.surface}
              hoverColor={active ? colors.accent : colors.elevated}
              style={[styles.chip, active ? { backgroundColor: colors.accent } : styles.chipIdle]}
            >
              <Text style={[styles.label, active && { color: colors.onAccent }]}>{t(labelKey)}</Text>
            </Press>
          );
        })}
      </ScrollView>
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
  brandName: { ...type.headline, fontSize: 20, fontWeight: "700", letterSpacing: -0.3 },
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
  chips: { alignItems: "center", gap: space(2), paddingHorizontal: space(4), marginTop: space(4) },
  chip: { height: 34, paddingHorizontal: space(3.5), borderRadius: 10, alignItems: "center", justifyContent: "center" },
  chipIdle: { backgroundColor: colors.surface, borderWidth: 1, borderColor: HAIRLINE },
  label: { ...type.subhead, color: colors.text, fontWeight: "600" },
});
