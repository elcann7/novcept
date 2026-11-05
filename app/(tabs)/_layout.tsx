import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { Icon, type IconName } from "../../src/ui/components";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { AccessoryPlayer } from "../../src/ui/AccessoryPlayer";
import { colors, space } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";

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

function FallbackTabs() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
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
    backgroundColor: "rgba(11,11,13,0.78)",
  },
  tab: { flex: 1, alignItems: "center", gap: 3 },
  label: { fontSize: 10.5, fontWeight: "600" },
});
