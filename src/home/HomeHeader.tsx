import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../ui/Text";
import { ProfileButton } from "../ui/ProfileButton";
import { Press } from "../ui/Press";
import { colors, panel, radius, space, type } from "../ui/theme";
import { useT, type Key } from "../i18n";

export type HomeFilter = "all" | "songs" | "mixes" | "playlists";

const CHIPS: [HomeFilter, Key][] = [
  ["all", "common.all"],
  ["songs", "common.songsTitle"],
  ["mixes", "common.mixes"],
  ["playlists", "common.playlists"],
];

// the avatar, then the filter chips on the same row (spotify's home header)
export function HomeHeader({ value, onChange }: { value: HomeFilter; onChange: (filter: HomeFilter) => void }) {
  const t = useT();
  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <ProfileButton size={36} />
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
              baseColor={active ? colors.accent : colors.elevated}
              hoverColor={active ? colors.accent : panel.elevatedHover}
              style={[styles.chip, { backgroundColor: active ? colors.accent : colors.elevated }]}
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
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space(4) },
  avatar: { marginRight: space(3) },
  chips: { alignItems: "center", gap: space(2), paddingRight: space(4) },
  chip: { height: 36, paddingHorizontal: space(3.5), borderRadius: radius.pill, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  label: { ...type.subhead, color: colors.text, fontWeight: "600" },
});
