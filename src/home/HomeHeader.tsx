import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../ui/Text";
import { ProfileButton } from "../ui/ProfileButton";
import { colors, fontSize, radius, space } from "../ui/theme";

export type HomeFilter = "all" | "songs" | "mixes" | "playlists";

const CHIPS: [HomeFilter, string][] = [
  ["all", "Hamısı"],
  ["songs", "Mahnılar"],
  ["mixes", "Mikslər"],
  ["playlists", "Playlistlər"],
];

// the avatar, then the filter chips on the same row (spotify's home header)
export function HomeHeader({ value, onChange }: { value: HomeFilter; onChange: (filter: HomeFilter) => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <ProfileButton size={32} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {CHIPS.map(([id, label]) => {
          const active = id === value;
          return (
            <Pressable
              key={id}
              onPress={() => onChange(id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.chip, active && { backgroundColor: colors.accent }, pressed && { opacity: 0.75 }]}
            >
              <Text style={[styles.label, active && { color: colors.onAccent }]}>{label}</Text>
            </Pressable>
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
  chip: { height: 32, paddingHorizontal: space(3.5), borderRadius: radius.pill, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  label: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
});
