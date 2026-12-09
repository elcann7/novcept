// iOS: Official iOS 26 NativeTabs (UITabBarController Liquid Glass + SF Symbols + Apple Music BottomAccessory).
// Android: Clean docked Mini-Player + Pill Tab Bar respecting system gesture insets.
import React from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Home, Library, Pause, Play, Search, SkipForward, User } from "lucide-react-native";
import { AccessoryMiniPlayer } from "../../src/components/AccessoryMiniPlayer";
import { Artwork, NovceptLogo, usePalette } from "../../src/components/NovceptKit";
import { useAppStore } from "../../src/store/useAppStore";

const ANDROID_TABS = [
  { name: "home", label: "Home", Icon: Home },
  { name: "search", label: "Search", Icon: Search },
  { name: "library", label: "Library", Icon: Library },
  { name: "profile", label: "Profile", Icon: User },
] as const;

function AndroidMiniPlayer() {
  const p = usePalette();
  const track = useAppStore((s) => s.queue[s.queueIndex]);
  const playing = useAppStore((s) => s.playing);
  const loading = useAppStore((s) => s.loading);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const startWave = useAppStore((s) => s.startWave);
  const setFullscreen = useAppStore((s) => s.setFullscreen);

  const onBarPress = () => {
    void Haptics.selectionAsync().catch(() => {});
    if (track) setFullscreen(true);
    else void startWave();
  };

  return (
    <Pressable
      onPress={onBarPress}
      style={[
        styles.miniBar,
        {
          backgroundColor: "rgba(24, 24, 30, 0.96)",
          borderColor: "rgba(255, 255, 255, 0.11)",
        },
      ]}
    >
      {track ? (
        <Artwork uri={track.artwork} size={38} radius={9} iconSize={16} />
      ) : (
        <View style={styles.idleBadge}>
          <NovceptLogo size={22} color={p.text} />
        </View>
      )}

      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, { color: p.text }]}>
          {track ? track.title : "Not Playing"}
        </Text>
        <Text numberOfLines={1} style={[styles.artist, { color: p.text2 }]}>
          {track ? track.artist : "Tap to start Your Wave"}
        </Text>
      </View>

      <Pressable
        hitSlop={10}
        onPress={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        style={styles.iconBtn}
      >
        {loading ? (
          <ActivityIndicator size="small" color={p.text} />
        ) : playing ? (
          <Pause size={19} color={p.text} fill={p.text} />
        ) : (
          <Play size={19} color={p.text} fill={p.text} style={{ marginLeft: 1.5 }} />
        )}
      </Pressable>

      {track ? (
        <Pressable
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation();
            void nextTrack();
          }}
          style={styles.iconBtn}
        >
          <SkipForward size={19} color={p.text} fill={p.text} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function AndroidBottomChrome({ state }: { state: { index: number; routes: Array<{ key: string; name: string }> } }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const p = usePalette();
  const activeRouteName = state.routes[state.index]?.name;

  return (
    <View
      style={[
        styles.androidDock,
        {
          backgroundColor: p.bg,
          paddingBottom: Math.max(10, insets.bottom + 6),
        },
      ]}
    >
      <AndroidMiniPlayer />
      <View style={styles.tabPill}>
        {ANDROID_TABS.map(({ name, label, Icon }) => {
          const focused = activeRouteName === name;
          return (
            <Pressable
              key={name}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                if (!focused) {
                  router.navigate(`/(tabs)/${name}` as never);
                }
              }}
              style={[styles.tabItem, focused && styles.tabItemActive]}
            >
              <Icon
                size={20}
                color={focused ? "#FFFFFF" : "rgba(255,255,255,0.58)"}
                strokeWidth={focused ? 2.3 : 1.9}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: focused ? "#FFFFFF" : "rgba(255,255,255,0.58)", fontWeight: focused ? "700" : "600" },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  if (Platform.OS !== "ios") {
    return (
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <AndroidBottomChrome state={props.state} />}
      >
        <Tabs.Screen name="home" options={{ title: "Home" }} />
        <Tabs.Screen name="search" options={{ title: "Search" }} />
        <Tabs.Screen name="library" options={{ title: "Library" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
    );
  }

  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      tintColor="#FFFFFF"
      iconColor={{ default: "rgba(255,255,255,0.62)", selected: "#FFFFFF" }}
      labelStyle={{
        default: { color: "rgba(255,255,255,0.62)", fontSize: 10, fontWeight: "600" },
        selected: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
      }}
    >
      <NativeTabs.BottomAccessory>
        <AccessoryMiniPlayer />
      </NativeTabs.BottomAccessory>

      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Icon sf={{ default: "magnifyingglass", selected: "magnifyingglass" }} />
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "music.note.list", selected: "music.note.list" }} />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

const styles = StyleSheet.create({
  androidDock: {
    paddingHorizontal: 12,
    paddingTop: 6,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  miniBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  idleBadge: {
    width: 38,
    height: 38,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  artist: {
    fontSize: 11.5,
    marginTop: 1,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(24, 24, 30, 0.94)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    padding: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    borderRadius: 20,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
});
