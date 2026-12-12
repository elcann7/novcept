import React, { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { ArrowDownToLine, Check, ExternalLink, RefreshCw, Trash2 } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { ScreenBackHeader, usePalette } from "../components/NovceptKit";
import { useMobileUpdater } from "../services/updater";
import { formatBytes } from "../theme/tokens";
import type { ThemeSurface } from "../types/music";

const SURFACE_OPTIONS: { id: ThemeSurface; label: string; hex: string }[] = [
  { id: "obsidian", label: "Obsidian", hex: "#09090B" },
  { id: "graphite", label: "Graphite", hex: "#111113" },
  { id: "midnight", label: "Midnight", hex: "#08090D" },
];

export function SettingsScreen() {
  const p = usePalette();
  const updater = useMobileUpdater();
  const displayName = useAppStore((s) => s.displayName);
  const handle = useAppStore((s) => s.handle);
  const profileBio = useAppStore((s) => s.profileBio);
  const authUser = useAppStore((s) => s.authUser);
  const cloudSync = useAppStore((s) => s.cloudSync);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const syncNow = useAppStore((s) => s.syncNow);
  const setAuthModalOpen = useAppStore((s) => s.setAuthModalOpen);
  const signOutAccount = useAppStore((s) => s.signOutAccount);

  const audioQuality = useAppStore((s) => s.audioQuality);
  const autoplay = useAppStore((s) => s.autoplay);
  const bestParts = useAppStore((s) => s.bestParts);
  const effects = useAppStore((s) => s.effects);
  const waveDiscovery = useAppStore((s) => s.waveDiscovery);
  const themeSurface = useAppStore((s) => s.themeSurface);
  const ambientGlow = useAppStore((s) => s.ambientGlow);
  const nativeDspAvailable = useAppStore((s) => s.nativeDspAvailable);
  const rowDensity = useAppStore((s) => s.rowDensity);
  const lyricsSize = useAppStore((s) => s.lyricsSize);
  const cacheMode = useAppStore((s) => s.cacheMode);
  const downloadedTracks = useAppStore((s) => s.downloadedTracks);
  const downloadsBytes = useAppStore((s) => s.downloadsBytes);
  const cachedTracks = useAppStore((s) => s.cachedTracks);
  const cacheBytes = useAppStore((s) => s.cacheBytes);

  const updateSettings = useAppStore((s) => s.updateSettings);
  const setBestParts = useAppStore((s) => s.setBestParts);
  const setEffects = useAppStore((s) => s.setEffects);
  const setWaveDiscovery = useAppStore((s) => s.setWaveDiscovery);
  const clearDownloads = useAppStore((s) => s.clearDownloads);
  const clearCache = useAppStore((s) => s.clearCache);
  const clearHistory = useAppStore((s) => s.clearHistory);
  const showToast = useAppStore((s) => s.showToast);

  const [nameInput, setNameInput] = useState(displayName);
  const [handleInput, setHandleInput] = useState(handle);
  const [bioInput, setBioInput] = useState(profileBio);

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title="Settings" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        {/* Account & Cloud Sync */}
        <Text style={[styles.eyebrow, { color: p.text3 }]}>ACCOUNT & PC SYNC</Text>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>novcept.com Account</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {authUser ? authUser.email || authUser.name : "Sign in with your PC account"}
              </Text>
            </View>
            <Pressable
              onPress={() => setAuthModalOpen(true)}
              style={[styles.pillBtn, { backgroundColor: p.accent }]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.ink }}>
                {authUser ? "Manage" : "Sign In"}
              </Text>
            </Pressable>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Cloud Sync (PC ↔ iPhone)</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {syncStatus === "syncing"
                  ? "Syncing now…"
                  : lastSyncedAt
                    ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : "Syncs liked songs, playlists, profile photo & stats"}
              </Text>
            </View>
            <Switch
              value={cloudSync}
              onValueChange={(v) => updateSettings({ cloudSync: v })}
              trackColor={{ false: "rgba(255,255,255,0.14)", true: p.accent }}
              thumbColor={cloudSync ? p.ink : "#fff"}
            />
          </View>

          {authUser ? (
            <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line, gap: 10 }]}>
              <Pressable
                disabled={syncStatus === "syncing"}
                onPress={() => void syncNow(false)}
                style={[styles.ghostBtn, { flex: 1, borderColor: p.line }]}
              >
                <RefreshCw size={14} color={p.text} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: p.text }}>
                  {syncStatus === "syncing" ? "Syncing…" : "Sync Now"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void signOutAccount()}
                style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 14 }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: p.danger }}>Sign Out</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Profile Edit */}
        <Text style={[styles.eyebrow, { color: p.text3, marginTop: 22 }]}>PROFILE DETAILS</Text>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line, padding: 14, gap: 10 }]}>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Display name"
            placeholderTextColor={p.text3}
            style={[styles.input, { color: p.text, borderColor: p.line }]}
          />
          <TextInput
            value={handleInput}
            onChangeText={setHandleInput}
            autoCapitalize="none"
            placeholder="@handle"
            placeholderTextColor={p.text3}
            style={[styles.input, { color: p.text, borderColor: p.line }]}
          />
          <TextInput
            value={bioInput}
            onChangeText={setBioInput}
            placeholder="Short bio…"
            placeholderTextColor={p.text3}
            style={[styles.input, { color: p.text, borderColor: p.line }]}
          />
          <Pressable
            onPress={() => {
              updateSettings({
                displayName: nameInput.trim(),
                handle: handleInput.trim(),
                profileBio: bioInput.trim(),
              });
              showToast("Profile saved");
            }}
            style={[styles.saveBtn, { backgroundColor: p.accent }]}
          >
            <Check size={14} color={p.ink} />
            <Text style={{ fontSize: 13.5, fontWeight: "700", color: p.ink }}>Save profile</Text>
          </Pressable>
        </View>

        {/* Audio & Playback */}
        <Text style={[styles.eyebrow, { color: p.text3, marginTop: 22 }]}>AUDIO & PLAYBACK</Text>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Audio quality</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>AAC streaming bitrate</Text>
            </View>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(
                [
                  ["high", "High"],
                  ["standard", "Standard"],
                ] as const
              ).map(([k, label]) => (
                <Pressable
                  key={k}
                  onPress={() => updateSettings({ audioQuality: k })}
                  style={[styles.segBtn, audioQuality === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: audioQuality === k ? p.text : p.text2 }}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Autoplay similar songs</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>Keep radio flowing when queue ends</Text>
            </View>
            <Switch
              value={autoplay}
              onValueChange={(v) => updateSettings({ autoplay: v })}
              trackColor={{ false: "rgba(255,255,255,0.14)", true: p.accent }}
              thumbColor={autoplay ? p.ink : "#fff"}
            />
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Best Parts chorus mode</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>Start songs at their chorus hook</Text>
            </View>
            <Switch
              value={bestParts}
              onValueChange={setBestParts}
              trackColor={{ false: "rgba(255,255,255,0.14)", true: p.accent }}
              thumbColor={bestParts ? p.ink : "#fff"}
            />
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Keep FX across tracks</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>Retain speed & pitch on track change</Text>
            </View>
            <Switch
              value={effects.keepAcrossTracks}
              onValueChange={(v) => setEffects({ keepAcrossTracks: v })}
              trackColor={{ false: "rgba(255,255,255,0.14)", true: p.accent }}
              thumbColor={effects.keepAcrossTracks ? p.ink : "#fff"}
            />
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <Text style={[styles.rowTitle, { color: p.text, flex: 1 }]}>Wave discovery</Text>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(["familiar", "balanced", "fresh"] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setWaveDiscovery(k)}
                  style={[styles.segBtn, waveDiscovery === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: "600", color: waveDiscovery === k ? p.text : p.text2 }}>
                    {k[0]!.toUpperCase() + k.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>DSP Audio Engine</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {nativeDspAvailable
                  ? "Native iOS AVAudioEngine (Reverb · 10-Band EQ · Varispeed)"
                  : "Expo Go preview mode (Native Reverb & EQ active in IPA)"}
              </Text>
            </View>
          </View>
        </View>
        <Text style={[styles.eyebrow, { color: p.text3, marginTop: 22 }]}>APPEARANCE · QUIET OBSIDIAN</Text>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <View style={{ padding: 14 }}>
            <Text style={[styles.rowTitle, { color: p.text, marginBottom: 10 }]}>Surface theme</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {SURFACE_OPTIONS.map((opt) => {
                const on = themeSurface === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => updateSettings({ themeSurface: opt.id })}
                    style={[
                      styles.surfaceTile,
                      {
                        borderColor: on ? p.accent : p.line,
                        backgroundColor: on ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.03)",
                      },
                    ]}
                  >
                    <View style={[styles.swatch, { backgroundColor: opt.hex }]} />
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.text, marginTop: 6 }}>{opt.label}</Text>
                    <Text style={{ fontSize: 10.5, color: p.text3 }}>{opt.hex}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ paddingHorizontal: 14, paddingVertical: 13, borderTopWidth: 1, borderTopColor: p.line }}>
            <Text style={[styles.rowTitle, { color: p.text }]}>Pixel Mosaic Glow</Text>
            <Text style={[styles.rowDesc, { color: p.text3, marginBottom: 10 }]}>
              Upper-screen ambient tile brightness
            </Text>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(
                [
                  [35, "Subtle"],
                  [65, "Balanced"],
                  [95, "Vivid"],
                ] as const
              ).map(([val, label]) => {
                const on = Math.abs(ambientGlow - val) <= 15;
                return (
                  <Pressable
                    key={label}
                    onPress={() => updateSettings({ ambientGlow: val })}
                    style={[styles.segBtn, { flex: 1 }, on && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "600", color: on ? p.text : p.text2 }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <Text style={[styles.rowTitle, { color: p.text, flex: 1 }]}>Track row density</Text>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(["comfortable", "compact"] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => updateSettings({ rowDensity: k })}
                  style={[styles.segBtn, rowDensity === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: rowDensity === k ? p.text : p.text2 }}>
                    {k[0]!.toUpperCase() + k.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <Text style={[styles.rowTitle, { color: p.text, flex: 1 }]}>Lyrics size</Text>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(["small", "medium", "large"] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => updateSettings({ lyricsSize: k })}
                  style={[styles.segBtn, lyricsSize === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: lyricsSize === k ? p.text : p.text2 }}>
                    {k[0]!.toUpperCase() + k.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Storage & Offline */}
        <Text style={[styles.eyebrow, { color: p.text3, marginTop: 22 }]}>STORAGE & OFFLINE</Text>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <View style={styles.row}>
            <Text style={[styles.rowTitle, { color: p.text, flex: 1 }]}>Auto-cache mode</Text>
            <View style={[styles.segWrap, { borderColor: p.line }]}>
              {(
                [
                  ["off", "Off"],
                  ["favorites", "Smart"],
                  ["all", "All"],
                ] as const
              ).map(([k, label]) => (
                <Pressable
                  key={k}
                  onPress={() => updateSettings({ cacheMode: k })}
                  style={[styles.segBtn, cacheMode === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: cacheMode === k ? p.text : p.text2 }}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Offline Downloads</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {downloadedTracks.length} songs · {formatBytes(downloadsBytes)}
              </Text>
            </View>
            <Pressable
              disabled={downloadedTracks.length === 0}
              onPress={() => void clearDownloads()}
              style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 12, opacity: downloadedTracks.length ? 1 : 0.4 }]}
            >
              <Trash2 size={13} color={p.text2} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Clear</Text>
            </Pressable>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Audio Cache</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {cachedTracks.length} songs · {formatBytes(cacheBytes)}
              </Text>
            </View>
            <Pressable
              disabled={cachedTracks.length === 0}
              onPress={() => void clearCache()}
              style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 12, opacity: cachedTracks.length ? 1 : 0.4 }]}
            >
              <Trash2 size={13} color={p.text2} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Clear</Text>
            </Pressable>
          </View>

          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Listening History</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>Clear recent tracks & playtime across your account</Text>
            </View>
            <Pressable
              onPress={clearHistory}
              style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 12 }]}
            >
              <Trash2 size={13} color={p.text2} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Clear</Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.eyebrow, { color: p.text3, marginTop: 22 }]}>UPDATES</Text>
        <View style={[styles.card, { borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: p.text }]}>Novcept v{updater.currentVersion}</Text>
              <Text style={[styles.rowDesc, { color: p.text3 }]}>
                {updater.phase === "checking"
                  ? "Checking GitHub Releases…"
                  : updater.phase === "downloading"
                    ? `Downloading v${updater.latestVersion} (${updater.percent}%)…`
                    : updater.phase === "ready"
                      ? `v${updater.latestVersion} downloaded — tap Install`
                      : updater.phase === "available"
                        ? `v${updater.latestVersion} is available`
                        : updater.phase === "upToDate"
                          ? "You are on the latest version"
                          : updater.phase === "error"
                            ? updater.error || "Update check failed"
                            : "Automatic update checks from novcept releases"}
              </Text>
            </View>
            {Platform.OS === "android" && updater.phase === "available" ? (
              <Pressable
                onPress={() => void updater.startAndroidUpdate()}
                style={[styles.pillBtn, { backgroundColor: p.text, flexDirection: "row", alignItems: "center", gap: 6 }]}
              >
                <ArrowDownToLine size={13} color={p.bg} />
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.bg }}>Update</Text>
              </Pressable>
            ) : Platform.OS === "android" && updater.phase === "downloading" ? (
              <Pressable
                onPress={updater.cancelAndroidUpdate}
                style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 12 }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Cancel ({updater.percent}%)</Text>
              </Pressable>
            ) : Platform.OS === "android" && updater.phase === "ready" ? (
              <Pressable
                onPress={updater.installDownloadedApk}
                style={[styles.pillBtn, { backgroundColor: p.text, flexDirection: "row", alignItems: "center", gap: 6 }]}
              >
                <RefreshCw size={13} color={p.bg} />
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.bg }}>Install</Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={updater.phase === "checking"}
                onPress={() => void updater.checkForUpdates(false)}
                style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 12, opacity: updater.phase === "checking" ? 0.5 : 1 }]}
              >
                <RefreshCw size={13} color={p.text2} />
                <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>
                  {updater.phase === "checking" ? "Checking…" : "Check"}
                </Text>
              </Pressable>
            )}
          </View>

          {Platform.OS === "ios" ? (
            <View style={[styles.row, { borderTopWidth: 1, borderTopColor: p.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>SideStore / AltStore Source</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>Add once for 1-tap iOS updates</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Pressable
                  onPress={() => void updater.openIosUpdater("sidestore")}
                  style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 10 }]}
                >
                  <ExternalLink size={12} color={p.text} />
                  <Text style={{ fontSize: 12, fontWeight: "600", color: p.text }}>SideStore</Text>
                </Pressable>
                <Pressable
                  onPress={() => void updater.openIosUpdater("altstore")}
                  style={[styles.ghostBtn, { borderColor: p.line, paddingHorizontal: 10 }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>AltStore</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        <Text style={{ textAlign: "center", fontSize: 12, color: p.text3, marginTop: 24 }}>
          Novcept Mobile v{updater.currentVersion} · {Platform.OS === "ios" ? "AVAudioEngine DSP" : "Native Android DSP"}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 130,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: "rgba(20, 20, 25, 0.56)",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  rowDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  pillBtn: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostBtn: {
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingHorizontal: 12,
    fontSize: 14,
  },
  saveBtn: {
    height: 40,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segWrap: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 9,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  segBtn: {
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  surfaceTile: {
    flex: 1,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
});
