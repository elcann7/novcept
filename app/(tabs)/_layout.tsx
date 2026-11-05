import { Tabs } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { Icon, type IconName } from "../../src/ui/components";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { colors, space } from "../../src/ui/theme";

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: "Dinlə", icon: "play-circle-outline", active: "play-circle" },
  search: { label: "Axtar", icon: "search-outline", active: "search" },
  library: { label: "Kitabxana", icon: "albums-outline", active: "albums" },
};

// glass tab bar with the mini player sitting on top of it
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      <MiniPlayer />
      <BlurView intensity={60} tint="dark" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]}>
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              style={styles.tab}
            >
              <Icon name={focused ? tab.active : tab.icon} size={25} color={focused ? colors.accent : colors.secondary} />
              <Text style={[styles.label, { color: focused ? colors.accent : colors.secondary }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="library" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bar: {
    flexDirection: "row",
    paddingTop: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: "rgba(11,11,13,0.72)",
  },
  tab: { flex: 1, alignItems: "center", gap: 3 },
  label: { fontSize: 10.5, fontWeight: "600" },
});
