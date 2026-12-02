import { Logo } from "../src/ui/Logo";
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Switch, Text as SystemText, View } from "react-native";
import { Text, TextInput } from "../src/ui/Text";
import { router } from "expo-router";
import Constants from "expo-constants";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Directory, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio } from "../modules/echo-audio";
import { Icon, IconButton, type IconName } from "../src/ui/components";
import { Avatar } from "../src/ui/Avatar";
import { Press, haptic } from "../src/ui/Press";
import { colors, radius, space, type, screenBg, whiteAlpha } from "../src/ui/theme";
import { useSettings, type CacheMode, type LyricsSize, type WaveNovelty } from "../src/store/settings";
import { useLibrary } from "../src/store/library";
import { useMixes } from "../src/store/mixes";
import { useForYou } from "../src/store/forYou";
import { usePlayer } from "../src/store/player";
import { writeJson } from "../src/store/storage";
import { usePicks } from "../src/store/picks";
import { confirmSignOut, openSignIn, useAccount } from "../src/backend/account";
import { useDesktop } from "../src/ui/desktop/desktop";
import { NOVELTY_LABEL } from "../src/services/wave";
import { LANGUAGES, deviceLanguage, setLanguage, useCurrentLanguage, useLanguage, useT, type Code, type Key, type T } from "../src/i18n";

type TabId = "account" | "playback" | "appearance" | "taste" | "shortcuts" | "storage" | "about";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({
  title,
  detail,
  right,
  onPress,
  last,
}: {
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Press
      scale={1}
      haptic="select"
      onPress={onPress}
      baseColor="transparent"
      hoverColor={onPress ? whiteAlpha(0.055) : "transparent"}
      style={styles.row}
    >
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowTitle}>{title}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        {right ?? (onPress ? <Icon name="chevron-forward" size={18} color={colors.tertiary} /> : null)}
      </View>
    </Press>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={(next) => {
        haptic("select");
        onChange(next);
      }}
      trackColor={{ true: colors.accent, false: colors.elevated }}
      thumbColor={value ? colors.bg : colors.secondary}
      {...({ activeThumbColor: colors.bg } as object)}
      ios_backgroundColor={colors.elevated}
    />
  );
}

function PillGroup<V extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={styles.pillBar}>
      {options.map((opt) => {
        const on = opt.value === value;
        return (
          <Press
            key={String(opt.value)}
            scale="button"
            onPress={() => onChange(opt.value)}
            baseColor={on ? colors.text : "transparent"}
            hoverColor={on ? colors.text : whiteAlpha(0.08)}
            style={styles.pillOpt}
          >
            <Text style={[styles.pillOptTxt, on && { color: colors.bg, fontWeight: "700" }]}>{opt.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const SegmentedControl = NativeSegmentedControl as unknown as ComponentType<SegmentedControlProps>;

const FADES = [0, 3, 6, 9, 12];
const LEVELS: WaveNovelty[] = ["known", "balanced", "fresh"];
const SIZES: { id: LyricsSize; label: Key }[] = [
  { id: "small", label: "settings.small" },
  { id: "medium", label: "settings.medium" },
  { id: "large", label: "settings.large" },
];

const CACHE_MODES: { id: CacheMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "favorites", label: "Favorites" },
  { id: "all", label: "All" },
];
const CACHE_HINT: Record<CacheMode, string> = {
  off: "Stream only, nothing is kept for offline",
  favorites: "Keep liked songs ready for offline",
  all: "Keep everything you play ready for offline",
};
const APP_VERSION = "3.1.0";

const SHORTCUTS: { keys: string[]; desc: string }[] = [
  { keys: ["Space"], desc: "Play / Pause current track" },
  { keys: ["Ctrl", "K"], desc: "Focus global search bar" },
  { keys: ["E"], desc: "Toggle Speed, Pitch & Reverb FX" },
  { keys: ["G"], desc: "Toggle 10-Band Equalizer" },
  { keys: ["Q"], desc: "Toggle floating Queue panel" },
  { keys: ["F"], desc: "Open Fullscreen Player & Lyrics" },
  { keys: ["Esc"], desc: "Close active modal or Fullscreen view" },
];

const formatBytes = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

function confirm(t: T, title: string, body: string, action: () => void) {
  if (Platform.OS === "web") {
    action();
    return;
  }
  Alert.alert(title, body, [
    { text: t("common.cancel"), style: "cancel" },
    { text: t("common.delete"), style: "destructive", onPress: action },
  ]);
}

function DesktopSettings() {
  const t = useT();
  const settings = useSettings();
  const downloads = useLibrary((s) => s.downloads);
  const pickedCount = usePicks((s) => s.picks.length);
  const dislikedCount = useLibrary((s) => Object.keys(s.disliked).length);
  const bestParts = usePlayer((s) => s.bestParts);
  const account = useAccount();
  const selectedLang = useLanguage((s) => s.language);
  const deviceLang = LANGUAGES.find((l) => l.code === deviceLanguage())!;

  const [tab, setTab] = useState<TabId>("account");
  const [nameDraft, setNameDraft] = useState(settings.displayName);
  const [handleDraft, setHandleDraft] = useState(settings.handle);
  const [savedToast, setSavedToast] = useState(false);
  const [devices, setDevices] = useState<{ id: string; label: string }[]>([]);
  const [outputId, setOutputId] = useState("default");

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const outs = list
          .filter((d) => d.kind === "audiooutput")
          .map((d, idx) => ({ id: d.deviceId || `out-${idx}`, label: d.label || (idx === 0 ? "System Default Output" : `Speaker ${idx + 1}`) }));
        if (outs.length) setDevices(outs);
      })
      .catch(() => {});
  }, []);

  const downloadBytes = useMemo(() => Object.values(downloads).reduce((sum, d) => sum + d.bytes, 0), [downloads]);

  const navItems: { id: TabId; label: string; icon: IconName }[] = [
    { id: "account", label: "Account", icon: "person-outline" },
    { id: "playback", label: "Playback", icon: "play-circle-outline" },
    { id: "appearance", label: "Appearance", icon: "color-palette-outline" },
    { id: "taste", label: "Radio & Taste", icon: "radio-outline" },
    { id: "shortcuts", label: "Shortcuts", icon: "keypad-outline" },
    { id: "storage", label: "Storage & Cache", icon: "server-outline" },
    { id: "about", label: "About", icon: "information-circle-outline" },
  ];

  const langRows: { id: Code | "system"; name: string }[] = [
    { id: "system", name: t("language.system", { name: deviceLang.name }) },
    ...LANGUAGES.map((l) => ({ id: l.code, name: l.name })),
  ];

  const saveProfile = () => {
    settings.set({
      displayName: nameDraft.trim(),
      handle: handleDraft.trim().replace(/^@+/, ""),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <View style={styles.deskRoot}>
      <View style={styles.deskWrap}>
        {/* Left Navigation Column */}
        <View style={styles.deskNav}>
          <Text style={styles.deskNavTitle}>{t("settings.title")}</Text>
          <View style={{ gap: 4, marginTop: 14 }}>
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <Press
                  key={item.id}
                  scale="row"
                  onPress={() => setTab(item.id)}
                  baseColor={active ? whiteAlpha(0.11) : "transparent"}
                  hoverColor={active ? whiteAlpha(0.13) : whiteAlpha(0.06)}
                  style={styles.deskNavItem}
                >
                  <Icon name={item.icon} size={17} color={active ? colors.white : colors.secondary} />
                  <Text style={[styles.deskNavText, active && { color: colors.white, fontWeight: "700" }]}>{item.label}</Text>
                </Press>
              );
            })}
          </View>
        </View>

        {/* Right Content Panel */}
        <ScrollView style={styles.deskMain} contentContainerStyle={{ paddingBottom: 64 }} showsVerticalScrollIndicator={false}>
          {tab === "account" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Account & Profile</Text>
              <Text style={styles.panelSub}>Manage your Novcept identity and cloud sync</Text>

              <View style={styles.deskCard}>
                <View style={styles.profileBanner}>
                  <Avatar size={64} />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={styles.profileName} numberOfLines={1}>
                      {settings.displayName.trim() || "Novcept Listener"}
                    </Text>
                    <Text style={styles.profileMeta} numberOfLines={1}>
                      {settings.handle ? `@${settings.handle}` : account.signedIn ? account.email : "Local desktop profile"}
                    </Text>
                  </View>
                  <Press
                    scale="button"
                    onPress={() => router.navigate("/profile" as never)}
                    baseColor={whiteAlpha(0.1)}
                    hoverColor={whiteAlpha(0.16)}
                    style={styles.smallBtn}
                  >
                    <Text style={styles.smallBtnTxt}>View Profile</Text>
                  </Press>
                </View>

                <View style={styles.formGrid}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.fieldLbl}>Display name</Text>
                    <TextInput
                      value={nameDraft}
                      onChangeText={setNameDraft}
                      placeholder="Your name"
                      placeholderTextColor={colors.tertiary}
                      style={styles.deskInput}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.fieldLbl}>Handle</Text>
                    <TextInput
                      value={handleDraft}
                      onChangeText={setHandleDraft}
                      placeholder="username"
                      placeholderTextColor={colors.tertiary}
                      style={styles.deskInput}
                    />
                  </View>
                </View>

                <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 18, paddingBottom: 16 }}>
                  <Press
                    scale="button"
                    onPress={saveProfile}
                    baseColor={savedToast ? "#4ade80" : colors.text}
                    hoverColor={savedToast ? "#4ade80" : "#e5e5e7"}
                    style={styles.primaryBtn}
                  >
                    <Text style={[styles.primaryBtnTxt, { color: colors.bg }]}>{savedToast ? "Saved ✓" : "Save changes"}</Text>
                  </Press>
                </View>
              </View>

              {account.enabled && account.ready ? (
                <View style={styles.deskCard}>
                  <Row
                    title={account.signedIn ? (account.email ?? "Signed in") : "Cloud Sync (Sign In)"}
                    detail={
                      account.signedIn
                        ? "Your playlists, likes and listening profile stay in sync"
                        : "Sign in with email code to sync playlists across PC, iOS & Android"
                    }
                    last
                    right={
                      account.signedIn ? (
                        <Press scale="button" onPress={confirmSignOut} baseColor="rgba(239,68,68,0.14)" hoverColor="rgba(239,68,68,0.22)" style={styles.smallBtn}>
                          <Text style={[styles.smallBtnTxt, { color: "#f87171" }]}>{t("settings.signOut")}</Text>
                        </Press>
                      ) : (
                        <Press scale="button" onPress={openSignIn} baseColor={colors.text} hoverColor="#e5e5e7" style={styles.smallBtn}>
                          <Text style={[styles.smallBtnTxt, { color: colors.bg }]}>{t("settings.signIn")}</Text>
                        </Press>
                      )
                    }
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {tab === "playback" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Playback & Audio</Text>
              <Text style={styles.panelSub}>Control crossfade blending, autoplay, and audio output</Text>

              <View style={styles.deskCard}>
                <Row
                  title={t("settings.autoRadio")}
                  detail={t("settings.autoRadioHint")}
                  right={<Toggle value={settings.radio} onChange={(radio) => settings.set({ radio })} />}
                />
                <View style={[styles.row, { paddingVertical: 14, paddingRight: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: whiteAlpha(0.08), flexDirection: "column", alignItems: "stretch", gap: 10 }]}>
                  <View>
                    <Text style={styles.rowTitle}>{t("settings.crossfade")}</Text>
                    <Text style={styles.detail}>
                      {settings.crossfade ? t("settings.crossfadeOn", { seconds: settings.crossfade }) : t("settings.crossfadeOff")}
                    </Text>
                  </View>
                  <PillGroup
                    value={settings.crossfade}
                    onChange={(crossfade) => settings.set({ crossfade })}
                    options={FADES.map((s) => ({ value: s, label: s ? `${s} s` : t("common.off") }))}
                  />
                </View>
                <Row
                  title={t("settings.keepEffects")}
                  detail={t("settings.keepEffectsHint")}
                  right={
                    <Toggle
                      value={settings.keepEffects}
                      onChange={(keepEffects) => usePlayer.getState().setKeepEffects(keepEffects)}
                    />
                  }
                />
                <Row
                  title="Best Parts Mode"
                  detail="Jump straight to each song's peak chorus or drop"
                  right={<Toggle value={bestParts} onChange={(on) => usePlayer.getState().setBestParts(on)} />}
                  last={!devices.length}
                />
                {devices.length > 0 ? (
                  <View style={{ padding: 16, gap: 8 }}>
                    <Text style={styles.rowTitle}>Audio Output Device</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {devices.slice(0, 6).map((d) => {
                        const on = outputId === d.id;
                        return (
                          <Press
                            key={d.id}
                            scale="button"
                            onPress={() => setOutputId(d.id)}
                            baseColor={on ? colors.text : whiteAlpha(0.07)}
                            hoverColor={on ? colors.text : whiteAlpha(0.12)}
                            style={styles.devicePill}
                          >
                            <Text style={[styles.deviceTxt, on && { color: colors.bg, fontWeight: "700" }]} numberOfLines={1}>
                              {d.label}
                            </Text>
                          </Press>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {tab === "appearance" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Appearance & Language</Text>
              <Text style={styles.panelSub}>Customize lyrics readability, ambient motion, and interface language</Text>

              <View style={styles.deskCard}>
                <Row
                  title={t("settings.textSize")}
                  detail="Lyrics font size in Fullscreen Player"
                  right={
                    <PillGroup
                      value={settings.lyricsSize}
                      onChange={(lyricsSize) => settings.set({ lyricsSize })}
                      options={SIZES.map((s) => ({ value: s.id, label: t(s.label) }))}
                    />
                  }
                />
                <Row
                  title={t("settings.motion")}
                  detail={t("settings.motionHint")}
                  right={<Toggle value={settings.ambientMotion} onChange={(ambientMotion) => settings.set({ ambientMotion })} />}
                  last
                />
              </View>

              <Text style={styles.subSectionTitle}>{t("settings.language")}</Text>
              <View style={[styles.deskCard, { padding: 12 }]}>
                <View style={styles.langGrid}>
                  {langRows.map((row) => {
                    const on = row.id === selectedLang;
                    return (
                      <Press
                        key={row.id}
                        scale="button"
                        onPress={() => setLanguage(row.id)}
                        baseColor={on ? whiteAlpha(0.14) : whiteAlpha(0.04)}
                        hoverColor={on ? whiteAlpha(0.16) : whiteAlpha(0.09)}
                        style={[styles.langChip, on && { borderColor: whiteAlpha(0.32) }]}
                      >
                        <SystemText style={[styles.langTxt, on && { fontWeight: "700", color: colors.white }]} numberOfLines={1}>
                          {row.name}
                        </SystemText>
                        {on ? <Icon name="checkmark" size={16} color={colors.white} /> : null}
                      </Press>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}

          {tab === "taste" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Radio & Discovery</Text>
              <Text style={styles.panelSub}>Tune how much familiar vs. new music Your Radio mixes in</Text>

              <View style={styles.deskCard}>
                {LEVELS.map((level, i) => {
                  const on = settings.waveNovelty === level;
                  return (
                    <Row
                      key={level}
                      title={t(NOVELTY_LABEL[level].title)}
                      detail={t("wave.note", { percent: NOVELTY_LABEL[level].percent })}
                      onPress={() => settings.set({ waveNovelty: level })}
                      right={
                        on ? (
                          <View style={styles.checkBadge}>
                            <Icon name="checkmark" size={14} color={colors.bg} />
                          </View>
                        ) : (
                          <View style={styles.uncheckBadge} />
                        )
                      }
                      last={i === LEVELS.length - 1}
                    />
                  );
                })}
              </View>

              <View style={styles.deskCard}>
                <Row
                  title={t("settings.retune")}
                  detail={pickedCount ? t("settings.artistsPicked", { count: pickedCount }) : "Pick artists you love to sharpen recommendations"}
                  onPress={() => router.push("/onboarding")}
                  last
                />
              </View>
            </View>
          ) : null}

          {tab === "shortcuts" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Keyboard Shortcuts</Text>
              <Text style={styles.panelSub}>Control playback and studio panels without leaving the keyboard</Text>

              <View style={styles.deskCard}>
                {SHORTCUTS.map((sc, i) => (
                  <Row
                    key={sc.desc}
                    title={sc.desc}
                    last={i === SHORTCUTS.length - 1}
                    right={
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {sc.keys.map((k) => (
                          <View key={k} style={styles.kbdKey}>
                            <Text style={styles.kbdKeyTxt}>{k}</Text>
                          </View>
                        ))}
                      </View>
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}

          {tab === "storage" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>Storage & Listening Data</Text>
              <Text style={styles.panelSub}>Manage offline tracks, cache, and recommendation history</Text>

              <View style={styles.deskCard}>
                <Row
                  title="Offline cache"
                  detail={CACHE_HINT[settings.cacheMode]}
                  right={
                    <PillGroup value={settings.cacheMode} onChange={(cacheMode) => settings.set({ cacheMode })} options={CACHE_MODES.map((m) => ({ value: m.id, label: m.label }))} />
                  }
                />
                <Row
                  title={t("settings.downloads")}
                  detail={`${t("common.songs", { count: Object.keys(downloads).length })} · ${formatBytes(downloadBytes)}`}
                  right={
                    Object.keys(downloads).length ? (
                      <Press
                        scale="button"
                        onPress={() => Object.keys(downloads).forEach((id) => useLibrary.getState().removeDownload(id))}
                        baseColor="rgba(239,68,68,0.14)"
                        hoverColor="rgba(239,68,68,0.22)"
                        style={styles.smallBtn}
                      >
                        <Text style={[styles.smallBtnTxt, { color: "#f87171" }]}>{t("common.delete")}</Text>
                      </Press>
                    ) : undefined
                  }
                />
                <Row
                  title={t("settings.dislikes")}
                  detail={t("common.songs", { count: dislikedCount })}
                  right={
                    dislikedCount ? (
                      <Press
                        scale="button"
                        onPress={() => {
                          writeJson("library.disliked", {});
                          writeJson("library.artistDislikes", {});
                          writeJson("library.avoid", {});
                          useLibrary.setState((state) => ({ disliked: {}, artistDislikes: {}, avoid: {}, tasteVersion: state.tasteVersion + 1 }));
                        }}
                        baseColor="rgba(239,68,68,0.14)"
                        hoverColor="rgba(239,68,68,0.22)"
                        style={styles.smallBtn}
                      >
                        <Text style={[styles.smallBtnTxt, { color: "#f87171" }]}>{t("settings.reset")}</Text>
                      </Press>
                    ) : undefined
                  }
                />
                <Row
                  title={t("settings.clearHistory")}
                  detail={t("settings.clearHistoryHint")}
                  last
                  right={
                    <Press
                      scale="button"
                      onPress={() => {
                        writeJson("library.recent", []);
                        writeJson("library.artistPlays", {});
                        writeJson("search.history.v2", []);
                        writeJson("library.skips", {});
                        useLibrary.setState({ recent: [], artistPlays: {}, skips: {} });
                        useMixes.getState().clear();
                        useForYou.getState().clear();
                      }}
                      baseColor="rgba(239,68,68,0.14)"
                      hoverColor="rgba(239,68,68,0.22)"
                      style={styles.smallBtn}
                    >
                      <Text style={[styles.smallBtnTxt, { color: "#f87171" }]}>Clear</Text>
                    </Press>
                  }
                />
              </View>
            </View>
          ) : null}

          {tab === "about" ? (
            <View style={styles.panelCol}>
              <Text style={styles.panelTitle}>About Novcept</Text>
              <Text style={styles.panelSub}>Studio-grade desktop music experience</Text>

              <View style={styles.deskCard}>
                <Row
                  title="Novcept Desktop"
                  detail="Version 1.5.1 · Windows x64"
                  right={<Logo size={24} color={colors.white} />}
                />
                <Row
                  title={t("settings.engine")}
                  detail="Web Audio Studio Engine · Dual-Deck Crossfade, 10-Band EQ, Convolver Reverb & Best Parts"
                />
                <Row title={t("settings.sources")} detail="YouTube Music · LRCLIB Synced Lyrics" last />
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const desktop = useDesktop();
  if (desktop) return <DesktopSettings />;

  const t = useT();
  const language = useCurrentLanguage();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const downloads = useLibrary((s) => s.downloads);
  const pickedCount = usePicks((s) => s.picks.length);
  const dislikedCount = useLibrary((s) => Object.keys(s.disliked).length);
  const downloadBytes = useMemo(() => Object.values(downloads).reduce((sum, d) => sum + d.bytes, 0), [downloads]);
  const native = EchoAudio.capabilities.reverb && Platform.OS === "ios";
  const account = useAccount();

  const clearCache = () => {
    try {
      const dir = new Directory(Paths.cache, "echo-audio");
      if (dir.exists) dir.delete();
    } catch {
      // nothing cached
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
          <IconButton name="chevron-back" size={26} onPress={() => router.back()} label={t("common.back")} haptic="select" />
        </View>
        <Text style={styles.heading}>{t("settings.title")}</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space(10) }}>
        {account.enabled && account.ready ? (
          <Group title={t("settings.account")}>
            {account.signedIn ? (
              <Row
                title={account.email ?? ""}
                last
                right={
                  <Press scale="button" onPress={confirmSignOut} hitSlop={10}>
                    <Text style={styles.signOut}>{t("settings.signOut")}</Text>
                  </Press>
                }
              />
            ) : (
              <Row title={t("settings.signIn")} onPress={openSignIn} last />
            )}
          </Group>
        ) : null}

        <Group title={t("settings.playback")}>
          <Row
            title={t("settings.autoRadio")}
            detail={t("settings.autoRadioHint")}
            right={<Toggle value={settings.radio} onChange={(radio) => settings.set({ radio })} />}
          />
          <Row
            title={t("settings.crossfade")}
            detail={settings.crossfade ? t("settings.crossfadeOn", { seconds: settings.crossfade }) : t("settings.crossfadeOff")}
            last
          />
          <View style={styles.fadeRow}>
            <SegmentedControl
              values={FADES.map((seconds) => (seconds ? t("common.sec", { n: seconds }) : t("common.off")))}
              selectedIndex={Math.max(0, FADES.indexOf(settings.crossfade))}
              onChange={(event) => settings.set({ crossfade: FADES[event.nativeEvent.selectedSegmentIndex] ?? 0 })}
              appearance="dark"
              style={styles.segmented}
            />
          </View>
          <Row
            title={t("settings.keepEffects")}
            detail={t("settings.keepEffectsHint")}
            right={<Toggle value={settings.keepEffects} onChange={(keepEffects) => settings.set({ keepEffects })} />}
            last
          />
        </Group>

        <Group title={t("settings.lyrics")}>
          <Row
            title={t("settings.textSize")}
            last
            right={
              <SegmentedControl
                values={SIZES.map((size) => t(size.label))}
                selectedIndex={Math.max(0, SIZES.findIndex((size) => size.id === settings.lyricsSize))}
                onChange={(event) => settings.set({ lyricsSize: SIZES[event.nativeEvent.selectedSegmentIndex]?.id ?? "medium" })}
                appearance="dark"
                style={[styles.segmented, { width: 190 }]}
              />
            }
          />
        </Group>

        <Group title={t("settings.appearance")}>
          <Row
            title={t("settings.language")}
            onPress={() => router.push("/language" as never)}
            right={
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                <Text style={styles.value}>{language.name}</Text>
                <Icon name="chevron-forward" size={18} color={colors.tertiary} />
              </View>
            }
          />
          <Row
            title={t("settings.motion")}
            detail={t("settings.motionHint")}
            right={<Toggle value={settings.ambientMotion} onChange={(ambientMotion) => settings.set({ ambientMotion })} />}
            last
          />
        </Group>

        <Group title={t("settings.taste")}>
          <Row
            title={t("settings.retune")}
            detail={pickedCount ? t("settings.artistsPicked", { count: pickedCount }) : undefined}
            onPress={() => router.push("/onboarding")}
            last
          />
        </Group>

        <Group title={t("settings.storage")}>
          <Row title="Offline cache" detail={CACHE_HINT[settings.cacheMode]} last />
          <View style={styles.fadeRow}>
            <SegmentedControl
              values={CACHE_MODES.map((mode) => mode.label)}
              selectedIndex={Math.max(0, CACHE_MODES.findIndex((mode) => mode.id === settings.cacheMode))}
              onChange={(event) => settings.set({ cacheMode: CACHE_MODES[event.nativeEvent.selectedSegmentIndex]?.id ?? "favorites" })}
              appearance="dark"
              style={styles.segmented}
            />
          </View>
          <Row
            title={t("settings.downloads")}
            detail={`${t("common.songs", { count: Object.keys(downloads).length })} · ${formatBytes(downloadBytes)}`}
            right={
              Object.keys(downloads).length ? (
                <Press
                  scale="button"
                  hitSlop={10}
                  onPress={() =>
                    confirm(t, t("settings.removeDownloads"), t("settings.removeDownloadsBody"), () =>
                      Object.keys(downloads).forEach((id) => useLibrary.getState().removeDownload(id)),
                    )
                  }
                >
                  <Text style={styles.danger}>{t("common.delete")}</Text>
                </Press>
              ) : undefined
            }
          />
          <Row
            title={t("settings.clearCache")}
            detail={t("settings.clearCacheHint")}
            onPress={() => confirm(t, t("settings.clearCache"), t("settings.clearCacheBody"), clearCache)}
          />
          <Row
            title={t("settings.dislikes")}
            detail={t("common.songs", { count: dislikedCount })}
            right={
              dislikedCount ? (
                <Press
                  scale="button"
                  hitSlop={10}
                  onPress={() =>
                    confirm(t, t("settings.resetDislikes"), t("settings.resetDislikesBody"), () => {
                      writeJson("library.disliked", {});
                      writeJson("library.artistDislikes", {});
                      writeJson("library.avoid", {});
                      useLibrary.setState((state) => ({ disliked: {}, artistDislikes: {}, avoid: {}, tasteVersion: state.tasteVersion + 1 }));
                    })
                  }
                >
                  <Text style={styles.danger}>{t("settings.reset")}</Text>
                </Press>
              ) : undefined
            }
          />
          <Row
            title={t("settings.clearHistory")}
            detail={t("settings.clearHistoryHint")}
            onPress={() =>
              confirm(t, t("settings.clearHistoryTitle"), t("settings.clearHistoryBody"), () => {
                writeJson("library.recent", []);
                writeJson("library.artistPlays", {});
                writeJson("search.history.v2", []);
                writeJson("library.skips", {});
                useLibrary.setState({ recent: [], artistPlays: {}, skips: {} });
                useMixes.getState().clear();
                useForYou.getState().clear();
              })
            }
            last
          />
        </Group>

        <Group title={t("settings.about")}>
          <Row
            title={`Novcept Mobile v${APP_VERSION}`}
            detail="Quiet Obsidian"
            right={
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
                <Text style={styles.value}>{Constants.expoConfig?.version ?? APP_VERSION}</Text>
                <Logo size={20} color={colors.secondary} />
              </View>
            }
          />
          <Row title={t("settings.engine")} detail={native ? t("settings.engineNative") : t("settings.engineWeb")} />
          <Row title={t("settings.sources")} detail={t("settings.sourcesValue")} last />
        </Group>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  // 2-column desktop workspace
  deskRoot: { flex: 1, paddingHorizontal: 28, paddingTop: 18 },
  deskWrap: { flex: 1, width: "100%", maxWidth: 1020, alignSelf: "center", flexDirection: "row", gap: 32, minHeight: 0 },
  deskNav: { width: 214, paddingTop: 6 },
  deskNavTitle: { ...type.title, fontSize: 26, fontWeight: "800", letterSpacing: -0.6, paddingHorizontal: 12 },
  deskNavItem: { flexDirection: "row", alignItems: "center", gap: 11, height: 40, paddingHorizontal: 12, borderRadius: 11 },
  deskNavText: { fontSize: 13.5, fontWeight: "500", color: colors.secondary },
  deskMain: { flex: 1, minWidth: 0, paddingTop: 6 },
  panelCol: { gap: 14 },
  panelTitle: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5, color: colors.text },
  panelSub: { fontSize: 13, color: colors.secondary, marginTop: -8, marginBottom: 4 },
  subSectionTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 0.9, textTransform: "uppercase", color: colors.tertiary, marginTop: 8 },
  deskCard: {
    borderRadius: 16,
    backgroundColor: whiteAlpha(0.048),
    borderWidth: 1,
    borderColor: whiteAlpha(0.09),
    overflow: "hidden",
  },
  profileBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: whiteAlpha(0.08),
  },
  profileName: { fontSize: 18, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  profileMeta: { fontSize: 13, color: colors.secondary },
  formGrid: { flexDirection: "row", gap: 14, padding: 18 },
  fieldLbl: { fontSize: 12, fontWeight: "600", color: colors.secondary },
  deskInput: {
    height: 40,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: whiteAlpha(0.06),
    borderWidth: 1,
    borderColor: whiteAlpha(0.12),
    color: colors.text,
    fontSize: 13.5,
    ...({ outlineStyle: "none" } as object),
  },
  smallBtn: { height: 32, paddingHorizontal: 14, borderRadius: 99, alignItems: "center", justifyContent: "center" },
  smallBtnTxt: { fontSize: 12.5, fontWeight: "700", color: colors.text },
  primaryBtn: { height: 36, paddingHorizontal: 18, borderRadius: 99, alignItems: "center", justifyContent: "center" },
  primaryBtnTxt: { fontSize: 13, fontWeight: "700" },
  pillBar: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 11,
    backgroundColor: whiteAlpha(0.065),
    gap: 3,
    alignSelf: "flex-start",
  },
  pillOpt: { height: 30, paddingHorizontal: 13, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  pillOptTxt: { fontSize: 12.5, fontWeight: "600", color: colors.secondary },
  devicePill: { maxWidth: 260, height: 32, paddingHorizontal: 12, borderRadius: 9, justifyContent: "center" },
  deviceTxt: { fontSize: 12, color: colors.secondary },
  langGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  langChip: {
    width: "31.8%",
    minWidth: 150,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  langTxt: { fontSize: 13, color: colors.secondary, flex: 1, textAlign: "left", writingDirection: "ltr" },
  checkBadge: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
  uncheckBadge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: whiteAlpha(0.24) },
  kbdKey: {
    minWidth: 30,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 7,
    backgroundColor: whiteAlpha(0.08),
    borderWidth: 1,
    borderColor: whiteAlpha(0.14),
    alignItems: "center",
    justifyContent: "center",
  },
  kbdKeyTxt: { fontSize: 11.5, fontWeight: "700", color: colors.text },

  // mobile
  // solid bar: scrolling rows stop at its hairline instead of bleeding behind the title
  header: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.08)", zIndex: 2 },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(2) },
  heading: { ...type.largeTitle, paddingHorizontal: space(4), marginTop: space(1), marginBottom: space(3) },
  group: { marginTop: space(6), paddingHorizontal: space(4) },
  groupTitle: { ...type.micro, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: space(2), marginLeft: space(4) },
  card: { backgroundColor: colors.surface, borderRadius: radius.md + 2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space(4) },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 52, paddingVertical: space(3), paddingRight: space(4) },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: whiteAlpha(0.08) },
  rowTitle: { ...type.body, fontSize: 14.5, fontWeight: "600" },
  detail: { ...type.subhead, fontSize: 12.5, marginTop: 2, color: colors.secondary },
  value: { ...type.body, color: colors.secondary },
  danger: { ...type.bodyStrong, color: colors.danger },
  signOut: { ...type.bodyStrong },
  fadeRow: { marginLeft: space(4), paddingRight: space(4), paddingBottom: space(3.5), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  segmented: { height: 32 },
});
