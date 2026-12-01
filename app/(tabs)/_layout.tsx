import { useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { Tabs, usePathname } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { type IconName } from "../../src/ui/components";
import { AppIcon } from "../../src/ui/icons";
import { Press } from "../../src/ui/Press";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { AccessoryPlayer } from "../../src/ui/AccessoryPlayer";
import { colors, space, type, bgAlpha } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { useDesktop } from "../../src/ui/desktop/desktop";
import { useT, type Key } from "../../src/i18n";

// one glyph per tab: regular when idle, filled (or bold where the shape has no fill) when active
const TABS: { name: string; label: Key; icon: IconName; active: "fill" | "bold" }[] = [
  { name: "index", label: "tab.home", icon: "home", active: "fill" },
  { name: "search", label: "tab.search", icon: "search-outline", active: "bold" },
  { name: "library", label: "tab.library", icon: "library", active: "fill" },
  { name: "create", label: "tab.create", icon: "add", active: "bold" },
];

// ios: the system tab bar (liquid glass on ios 26), search on its own glass button
// and the mini player as the tab bar's bottom accessory, like apple music
function IosTabs() {
  const t = useT();
  const hasTrack = usePlayer((state) => state.queue.length > 0);
  return (
    <NativeTabs tintColor={colors.text} minimizeBehavior="onScrollDown">
      {hasTrack ? (
        <NativeTabs.BottomAccessory>
          <AccessoryPlayer />
        </NativeTabs.BottomAccessory>
      ) : null}
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
        <NativeTabs.Trigger.Label>{t("tab.home")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "books.vertical", selected: "books.vertical.fill" }} md="library_music" />
        <NativeTabs.Trigger.Label>{t("tab.library")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Icon sf="plus" md="add" />
        <NativeTabs.Trigger.Label>{t("tab.create")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" role="search" disableAutomaticSearchActivation>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        <NativeTabs.Trigger.Label>{t("tab.search")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

// web preview / android: the same four tabs, spotify style, mini player on top
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      {/* content fades out under the player instead of being cut by an edge */}
      <LinearGradient colors={[bgAlpha(0), colors.bg]} pointerEvents="none" style={styles.fade} />
      <MiniPlayer />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]}>
        {state.routes.map((route, index) => {
          const tab = TABS.find((item) => item.name === route.name);
          if (!tab) return null;
          const focused = state.index === index;
          return (
            <Press
              key={route.key}
              scale="button"
              haptic={focused ? undefined : "select"}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => !focused && navigateToTab(route.key)}
              style={styles.tab}
            >
              <AppIcon name={tab.icon} size={24} weight={focused ? tab.active : "regular"} color={focused ? colors.text : colors.secondary} />
              <Text style={[type.micro, { color: focused ? colors.text : colors.secondary }]}>{t(tab.label)}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const TAB_OF_PATH: [string, string][] = [
  ["/search", "search"],
  ["/library", "library"],
  ["/create", "create"],
];

function FallbackTabs() {
  // pc: the shell draws the icon rail and the player bar, so the tab bar goes away
  const desktop = useDesktop();
  // which tab is on screen, from the url; a page opened on top (panel, playlist) keeps the last one
  const path = usePathname();
  const lastTab = useRef("index");
  const hit = path === "/" || path === "/index" ? "index" : TAB_OF_PATH.find(([prefix]) => path.startsWith(prefix))?.[1];
  if (hit) lastTab.current = hit;
  const shownTab = lastTab.current;
  return (
    <Tabs
      tabBar={(props) => (desktop ? null : <TabBar {...props} />)}
      screenOptions={({ route }) => ({
        headerShown: false,
        // pc: scenes are see-through (the shell paints the backdrop), and react-native-screens
        // doesn't detach inactive tabs on web, so hide them by hand or they show through
        sceneStyle: desktop
          ? { backgroundColor: "transparent", display: route.name === shownTab ? "flex" : "none" }
          : { backgroundColor: colors.bg },
      })}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} />
      ))}
    </Tabs>
  );
}

export default function TabsLayout() {
  return Platform.OS === "ios" ? <IosTabs /> : <FallbackTabs />;
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
  fade: { position: "absolute", left: 0, right: 0, top: -space(8), bottom: 0 },
  bar: {
    flexDirection: "row",
    paddingTop: space(2),
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: "center", gap: space(1), minHeight: 44 },
});
