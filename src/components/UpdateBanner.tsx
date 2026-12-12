import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowDownToLine, ExternalLink, RefreshCw, X } from "lucide-react-native";
import { usePalette } from "./NovceptKit";
import { useMobileUpdater } from "../services/updater";

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const p = usePalette();
  const phase = useMobileUpdater((s) => s.phase);
  const latestVersion = useMobileUpdater((s) => s.latestVersion);
  const percent = useMobileUpdater((s) => s.percent);
  const receivedBytes = useMobileUpdater((s) => s.receivedBytes);
  const totalBytes = useMobileUpdater((s) => s.totalBytes);
  const assetSize = useMobileUpdater((s) => s.assetSize);
  const dismissedVersion = useMobileUpdater((s) => s.dismissedVersion);
  const startAndroidUpdate = useMobileUpdater((s) => s.startAndroidUpdate);
  const cancelAndroidUpdate = useMobileUpdater((s) => s.cancelAndroidUpdate);
  const installDownloadedApk = useMobileUpdater((s) => s.installDownloadedApk);
  const openIosUpdater = useMobileUpdater((s) => s.openIosUpdater);
  const dismissBanner = useMobileUpdater((s) => s.dismissBanner);

  const visible =
    (phase === "available" || phase === "downloading" || phase === "ready") &&
    dismissedVersion !== latestVersion;

  if (!visible) return null;

  return (
    <View style={[styles.wrap, { top: insets.top + 10 }]} pointerEvents="box-none">
      <View style={[styles.card, { borderColor: p.lineStrong }]}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: p.text }]} numberOfLines={1}>
              {phase === "ready"
                ? `Novcept v${latestVersion} ready`
                : phase === "downloading"
                  ? `Downloading v${latestVersion}…`
                  : `Novcept v${latestVersion} available`}
            </Text>
            <Text style={[styles.sub, { color: p.text3 }]} numberOfLines={1}>
              {phase === "ready"
                ? "Tap Install to update in place."
                : phase === "downloading"
                  ? totalBytes > 0
                    ? `${formatMb(receivedBytes)} / ${formatMb(totalBytes)} (${percent}%)`
                    : `${percent}%`
                  : Platform.OS === "ios"
                    ? `Update via SideStore / AltStore · ${formatMb(assetSize) || "IPA"}`
                    : `Android APK · ${formatMb(assetSize) || "Direct install"}`}
            </Text>
          </View>
          {phase !== "downloading" ? (
            <Pressable onPress={dismissBanner} hitSlop={10} style={styles.closeBtn}>
              <X size={15} color={p.text3} />
            </Pressable>
          ) : null}
        </View>

        {phase === "downloading" ? (
          <View style={{ marginTop: 10 }}>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.max(4, percent)}%`, backgroundColor: p.text }]} />
            </View>
            <Pressable onPress={cancelAndroidUpdate} style={{ alignSelf: "flex-end", marginTop: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: p.text3 }}>Cancel</Text>
            </Pressable>
          </View>
        ) : Platform.OS === "android" ? (
          <View style={styles.actions}>
            {phase === "ready" ? (
              <Pressable onPress={installDownloadedApk} style={[styles.primaryBtn, { backgroundColor: p.text }]}>
                <RefreshCw size={13} color={p.bg} />
                <Text style={[styles.primaryText, { color: p.bg }]}>Install update</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => void startAndroidUpdate()} style={[styles.primaryBtn, { backgroundColor: p.text }]}>
                <ArrowDownToLine size={13} color={p.bg} />
                <Text style={[styles.primaryText, { color: p.bg }]}>Update now</Text>
              </Pressable>
            )}
            <Pressable onPress={dismissBanner} style={[styles.ghostBtn, { borderColor: p.line }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "600", color: p.text2 }}>Later</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.actions}>
            <Pressable onPress={() => void openIosUpdater("sidestore")} style={[styles.primaryBtn, { backgroundColor: p.text }]}>
              <ExternalLink size={13} color={p.bg} />
              <Text style={[styles.primaryText, { color: p.bg }]}>SideStore</Text>
            </Pressable>
            <Pressable onPress={() => void openIosUpdater("altstore")} style={[styles.ghostBtn, { borderColor: p.line }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "600", color: p.text }}>AltStore</Text>
            </Pressable>
            <Pressable onPress={() => void openIosUpdater("ipa")} style={[styles.ghostBtn, { borderColor: p.line }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "600", color: p.text2 }}>IPA</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 180,
  },
  card: {
    backgroundColor: "rgba(18, 18, 22, 0.96)",
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  sub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  barTrack: {
    height: 5,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.1)",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 99,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 11,
  },
  primaryBtn: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  primaryText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  ghostBtn: {
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
