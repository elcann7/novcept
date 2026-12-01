import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { Avatar } from "../src/ui/Avatar";
import { colors, radius, space, type, whiteAlpha, blackAlpha } from "../src/ui/theme";
import { useSettings } from "../src/store/settings";
import { useLibrary } from "../src/store/library";
import { useT } from "../src/i18n";

function Item({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Press scale="row" haptic="select" onPress={onPress} hoverColor={whiteAlpha(0.06)} style={styles.item}>
      <Icon name={icon} size={24} />
      <Text style={styles.itemText}>{label}</Text>
    </Press>
  );
}

// spotify's side menu: who you are, your listening, settings
export default function MenuScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const panel = Math.min(340, width * 0.84);
  const slide = useRef(new Animated.Value(-panel)).current;
  const name = useSettings((state) => state.displayName);
  const recent = useLibrary((state) => state.recent.length);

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
        <Press
          scale="row"
          haptic="select"
          onPress={() => close(() => router.push("/profile"))}
          baseColor={whiteAlpha(0.06)}
          hoverColor={whiteAlpha(0.1)}
          style={styles.profile}
        >
          <Avatar size={56} />
          <View style={{ flex: 1 }}>
            <Text style={type.title} numberOfLines={1}>
              {name.trim() || t("menu.profile")}
            </Text>
            <Text style={styles.edit}>{t("menu.viewProfile")}</Text>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.tertiary} />
        </Press>

        <Item
          icon="time-outline"
          label={`${t("home.recent")}${recent ? ` · ${recent}` : ""}`}
          onPress={() => close(() => router.push("/list/recent"))}
        />
        <Item icon="arrow-down-circle-outline" label={t("lib.downloads")} onPress={() => close(() => router.push("/list/downloads"))} />
        <Item icon="settings-outline" label={t("menu.settings")} onPress={() => close(() => router.push("/settings"))} />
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
  edit: { ...type.subhead, marginTop: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: space(4), paddingHorizontal: space(3), height: 56, borderRadius: radius.md },
  itemText: { ...type.headline },
});
