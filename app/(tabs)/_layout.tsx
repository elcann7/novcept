import { useRef } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { Tabs, usePathname } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { Icon, type IconName } from "../../src/ui/components";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { AccessoryPlayer } from "../../src/ui/AccessoryPlayer";
import { colors, space, fontSize, bgAlpha } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { useDesktop } from "../../src/ui/desktop/desktop";

const TABS: { name: string; label: string; icon: IconName; active: IconName }[] = [
  { name: "index", label: "Əsas", icon: "home-outline", active: "home" },
  { name: "search", label: "Axtar", icon: "search-outline", active: "search" },
  { name: "library", label: "Kitabxana", icon: "library-outline", active: "library" },
  { name: "create", label: "Yarat", icon: "add", active: "add" },
];

// ios: the system tab bar (liquid glass on ios 26), search on its own glass button
// and the mini player as the tab bar's bottom accessory, like apple music
function IosTabs() {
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
        <NativeTabs.Trigger.Label>Əsas</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "books.vertical", selected: "books.vertical.fill" }} md="library_music" />
        <NativeTabs.Trigger.Label>Kitabxana</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Icon sf="plus" md="add" />
        <NativeTabs.Trigger.Label>Yarat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" role="search" disableAutomaticSearchActivation>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        <NativeTabs.Trigger.Label>Axtar</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

// web preview / android: the same four tabs, spotify style, mini player on top
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      <MiniPlayer />
      <BlurView intensity={60} tint="dark" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]}>
        {state.routes.map((route, index) => {
          const tab = TABS.find((item) => item.name === route.name);
          if (!tab) return null;
          const focused = state.index === index;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => !focused && navigateToTab(route.key)}
              style={styles.tab}
            >
              <Icon name={focused ? tab.active : tab.icon} size={25} color={focused ? colors.text : colors.secondary} />
              <Text style={[styles.label, { color: focused ? colors.text : colors.secondary }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </BlurView>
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
  bar: {
    flexDirection: "row",
    paddingTop: space(2),
    backgroundColor: bgAlpha(0.78),
  },
  tab: { flex: 1, alignItems: "center", gap: 3 },
  label: { fontSize: fontSize.nano, fontWeight: "600" },
});
