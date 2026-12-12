import React, { useEffect } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { registerRouterBridge, useAppStore } from "../src/store/useAppStore";
import { usePalette } from "../src/components/NovceptKit";
import { FullscreenPlayer } from "../src/components/FullscreenPlayer";
import { UpdateBanner } from "../src/components/UpdateBanner";
import { ActionSheetModal, AuthModal, CreatePlaylistModal, FxSheet, WaveSettingsModal } from "../src/components/Overlays";
import { useMobileUpdater } from "../src/services/updater";
import type { RouteView, TabKey } from "../src/types/music";

function ToastOverlay() {
  const toast = useAppStore((s) => s.toast);
  const insets = useSafeAreaInsets();
  const p = usePalette();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[styles.toastWrap, { top: insets.top + 10 }]}>
      <View style={[styles.toastPill, { backgroundColor: "rgba(24, 24, 29, 0.94)", borderColor: p.lineStrong }]}>
        <Text numberOfLines={1} style={[styles.toastText, { color: p.text }]}>
          {toast}
        </Text>
      </View>
    </View>
  );
}

function RootShell() {
  const p = usePalette();
  const router = useRouter();
  const segments = useSegments();

  const loadCatalog = useAppStore((s) => s.loadCatalog);
  const refreshAuthSession = useAppStore((s) => s.refreshAuthSession);
  const refreshDownloadsList = useAppStore((s) => s.refreshDownloadsList);
  const refreshCacheList = useAppStore((s) => s.refreshCacheList);

  // Boot catalog, cloud session, downloads & cache once + silent update check + foreground sync
  useEffect(() => {
    void loadCatalog();
    void refreshAuthSession();
    void refreshDownloadsList();
    void refreshCacheList();

    const updateTimer = setTimeout(() => void useMobileUpdater.getState().checkForUpdates(true), 4500);
    let lastFgSyncAt = Date.now();
    const appStateSub = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      const st = useAppStore.getState();
      if (!st.authUser || !st.cloudSync || st.syncStatus === "syncing") return;
      const now = Date.now();
      if (now - lastFgSyncAt < 45_000) return;
      lastFgSyncAt = now;
      void st.syncNow(true);
    });
    return () => {
      clearTimeout(updateTimer);
      appStateSub.remove();
    };
  }, [loadCatalog, refreshAuthSession, refreshDownloadsList, refreshCacheList]);

  // Keep store activeTab synchronized with native iOS UITabBarController selection
  useEffect(() => {
    const seg = (segments as string[])[1];
    if (seg === "home" || seg === "search" || seg === "library" || seg === "profile") {
      if (useAppStore.getState().activeTab !== seg) {
        useAppStore.setState({ activeTab: seg });
      }
    }
  }, [segments]);

  // Register expo-router native navigation bridge so store.navigate() pushes native iOS stacks
  useEffect(() => {
    const tabFor = (preferred: TabKey, allowed: TabKey[]): TabKey =>
      allowed.includes(preferred) ? preferred : allowed[0]!;

    registerRouterBridge({
      switchTab: (tab) => {
        router.navigate(`/(tabs)/${tab}` as never);
      },
      navigate: (next: RouteView) => {
        const active = useAppStore.getState().activeTab;
        switch (next.name) {
          case "home":
          case "search":
          case "library":
          case "profile":
            router.navigate(`/(tabs)/${next.name}` as never);
            break;
          case "liked":
            router.push("/(tabs)/library/liked" as never);
            break;
          case "downloads":
            router.push("/(tabs)/library/downloads" as never);
            break;
          case "cached":
            router.push("/(tabs)/library/cached" as never);
            break;
          case "settings": {
            const t = tabFor(active, ["profile", "home"]);
            router.push(`/(tabs)/${t}/settings` as never);
            break;
          }
          case "mix": {
            const t = tabFor(active, ["home", "library"]);
            router.push(`/(tabs)/${t}/mix/${encodeURIComponent(next.id)}` as never);
            break;
          }
          case "playlist":
            router.push(`/(tabs)/${active}/playlist/${encodeURIComponent(next.id)}` as never);
            break;
          case "sharedPlaylist":
            router.push(`/p/${encodeURIComponent(next.id)}` as never);
            break;
          case "album":
            router.push(`/(tabs)/${active}/album/${encodeURIComponent(next.id)}` as never);
            break;
          case "artist":
            router.push(`/(tabs)/${active}/artist/${encodeURIComponent(next.id)}` as never);
            break;
        }
      },
      goBack: () => {
        if (router.canGoBack()) router.back();
      },
    });
    return () => registerRouterBridge(null);
  }, [router]);

  return (
    <View style={[styles.root, { backgroundColor: p.bg }]}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="p/[id]" options={{ headerShown: false }} />
      </Stack>

      <FullscreenPlayer />
      <AuthModal />
      <CreatePlaylistModal />
      <WaveSettingsModal />
      <FxSheet />
      <ActionSheetModal />
      <UpdateBanner />
      <ToastOverlay />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RootShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  toastWrap: {
    position: "absolute",
    left: 20,
    right: 20,
    alignItems: "center",
    zIndex: 200,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  toastText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
