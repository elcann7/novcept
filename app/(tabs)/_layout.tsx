import { useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { Tabs, usePathname } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { type IconName } from "../../src/ui/components";
import { AppIcon } from "../../src/ui/icons";
import { Press } from "../../src/ui/Press";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { AccessoryPlayer } from "../../src/ui/AccessoryPlayer";
import { colors, space, whiteAlpha } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { useDesktop } from "../../src/ui/desktop/desktop";

// Novcept-PC's LeftRail, as a bottom bar: Home, Search, Library, Profile.
// one matte Quiet Obsidian bar on iOS, Android and web (no system glass).
const TABS: { name: string; label: string; icon: IconName; active: "fill" | "bold" }[] = [
  { name: "index", label: "Home", icon: "home", active: "fill" },
  { name: "search", label: "Search", icon: "search-outline", active: "bold" },
  { name: "library", label: "Library", icon: "library", active: "fill" },
  { name: "profile", label: "Profile", icon: "person-outline", active: "fill" },
];

const INACTIVE = "#8E8E93";
const BAR_BG = "#09090B";

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      <MiniPlayer />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]}>
        {state.routes.map((route, index) => {
          const tab = TABS.find((item) => item.name === route.name);
          if (!tab) return null;
          const focused = state.index === index;
          const color = focused ? colors.text : INACTIVE;
          return (
            <Press
              key={route.key}
              scale="button"
              haptic={focused ? undefined : "select"}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: focused }}
              onPress={() => !focused && navigateToTab(route.key)}
              style={styles.tab}
            >
              <AppIcon name={tab.icon} size={24} weight={focused ? tab.active : "regular"} color={color} />
              <Text style={[styles.label, { color }]}>{tab.label}</Text>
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
  ["/profile", "profile"],
];

// iOS: native Apple Liquid Glass tab bar (iOS 26+) with the PC-matched 4 tabs
// (Home, Library, Profile + separated Liquid Glass Search button) and Apple Music-style
// floating Liquid Glass mini-player accessory.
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
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "books.vertical", selected: "books.vertical.fill" }} md="library_music" />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="person" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" role="search" disableAutomaticSearchActivation>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function AndroidAndWebTabs() {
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
      {/* the old "create" tab stays a valid route (router.push("/create")) but has no tab button */}
      <Tabs.Screen name="create" options={{ href: null }} />
    </Tabs>
  );
}

export default function TabsLayout() {
  return Platform.OS === "ios" ? <IosTabs /> : <AndroidAndWebTabs />;
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "transparent" },
  bar: {
    flexDirection: "row",
    paddingTop: space(2),
    backgroundColor: BAR_BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: whiteAlpha(0.08),
  },
  tab: { flex: 1, alignItems: "center", gap: 3, minHeight: 46 },
  label: { fontSize: 11, fontWeight: "600", letterSpacing: 0.2 },
});
