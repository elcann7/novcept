import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../src/ui/components";
import { colors, radius, space, type, whiteAlpha, blackAlpha, fontSize } from "../src/ui/theme";
import { useSettings } from "../src/store/settings";
import { useLibrary } from "../src/store/library";

function Item({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={24} />
      <Text style={styles.itemText}>{label}</Text>
    </Pressable>
  );
}

// spotify's side menu: who you are, your listening, settings
export default function MenuScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const panel = Math.min(340, width * 0.84);
  const slide = useRef(new Animated.Value(-panel)).current;
  const name = useSettings((state) => state.displayName);
  const recent = useLibrary((state) => state.recent.length);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  useEffect(() => {
    Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [slide]);

  const close = (then?: () => void) =>
    Animated.timing(slide, { toValue: -panel, duration: 180, useNativeDriver: true }).start(() => {
      router.back();
      if (then) setTimeout(then, 60);
    });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={styles.scrim} onPress={() => close()} />
      <Animated.View
        style={[styles.panel, { width: panel, paddingTop: insets.top + space(4), transform: [{ translateX: slide }] }]}
      >
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(name.trim()[0] ?? "E").toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            {editing ? (
              <TextInput
                autoFocus
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => {
                  useSettings.getState().set({ displayName: draft.trim() || name });
                  setEditing(false);
                }}
                onBlur={() => setEditing(false)}
                style={styles.nameInput}
                returnKeyType="done"
              />
            ) : (
              <Text style={type.title} numberOfLines={1}>
                {name}
              </Text>
            )}
            <Pressable onPress={() => setEditing(true)}>
              <Text style={styles.edit}>Adı dəyiş</Text>
            </Pressable>
          </View>
        </View>

        <Item icon="stats-chart" label="Dinləmə statistikası" onPress={() => close(() => router.push("/stats"))} />
        <Item
          icon="time-outline"
          label={`Son dinlənilənlər${recent ? ` · ${recent}` : ""}`}
          onPress={() => close(() => router.push("/list/recent"))}
        />
        <Item icon="arrow-down-circle-outline" label="Yükləmələr" onPress={() => close(() => router.push("/list/downloads"))} />
        <Item icon="settings-outline" label="Ayarlar" onPress={() => close(() => router.push("/settings"))} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: blackAlpha(0.55) },
  panel: { position: "absolute", top: 0, bottom: 0, left: 0, backgroundColor: colors.surface, paddingHorizontal: space(4) },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    padding: space(3),
    borderRadius: radius.lg,
    backgroundColor: whiteAlpha(0.06),
    marginBottom: space(5),
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.text, fontSize: fontSize.xxl, fontWeight: "700" },
  edit: { color: colors.secondary, fontSize: fontSize.subhead, marginTop: 2 },
  nameInput: { color: colors.text, fontSize: fontSize.xl, fontWeight: "700", paddingVertical: 0 },
  item: { flexDirection: "row", alignItems: "center", gap: space(4), paddingVertical: space(4) },
  itemText: { color: colors.text, fontSize: fontSize.headline, fontWeight: "600" },
});
