import { Logo } from "../src/ui/Logo";
import { useMemo, type ComponentType, type ReactNode } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import Constants from "expo-constants";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Directory, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio } from "../modules/echo-audio";
import { Icon, IconButton } from "../src/ui/components";
import { Press, haptic } from "../src/ui/Press";
import { colors, radius, space, type, screenBg, whiteAlpha } from "../src/ui/theme";
import { useSettings, type LyricsSize } from "../src/store/settings";
import { useLibrary } from "../src/store/library";
import { useMixes } from "../src/store/mixes";
import { useForYou } from "../src/store/forYou";
import { writeJson } from "../src/store/storage";
import { usePicks } from "../src/store/picks";
import { confirmSignOut, openSignIn, useAccount } from "../src/backend/account";
import { useCurrentLanguage, useT, type Key, type T } from "../src/i18n";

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
      baseColor={colors.surface}
      hoverColor={onPress ? whiteAlpha(0.06) : colors.surface}
      style={styles.row}
    >
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}>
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

// the system's own segmented control (its typings predate react 19's class types)
const SegmentedControl = NativeSegmentedControl as unknown as ComponentType<SegmentedControlProps>;

const FADES = [0, 3, 6, 9, 12];

const SIZES: { id: LyricsSize; label: Key }[] = [
  { id: "small", label: "settings.small" },
  { id: "medium", label: "settings.medium" },
  { id: "large", label: "settings.large" },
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

export default function SettingsScreen() {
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
      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label={t("common.back")} haptic="select" />
      </View>
      <Text style={styles.heading}>{t("settings.title")}</Text>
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
            title="Novcept"
            right={
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
                <Text style={styles.value}>{Constants.expoConfig?.version ?? "1.0"}</Text>
                <Logo size={20} color={colors.secondary} />
              </View>
            }
          />
          <Row
            title={t("settings.engine")}
            detail={native ? t("settings.engineNative") : t("settings.engineWeb")}
          />
          <Row title={t("settings.sources")} detail={t("settings.sourcesValue")} last />
        </Group>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(2) },
  heading: { ...type.largeTitle, paddingHorizontal: space(4), marginTop: space(1), marginBottom: space(2) },
  group: { marginTop: space(6), paddingHorizontal: space(4) },
  groupTitle: { ...type.micro, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: space(2), marginLeft: space(4) },
  card: { backgroundColor: colors.surface, borderRadius: radius.md + 2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space(4) },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 48, paddingVertical: space(3), paddingRight: space(4) },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowTitle: { ...type.body, fontSize: 16 },
  detail: { ...type.subhead, fontSize: 13, marginTop: 2 },
  value: { ...type.body, color: colors.secondary },
  danger: { ...type.bodyStrong, color: colors.danger },
  signOut: { ...type.bodyStrong },
  fadeRow: { marginLeft: space(4), paddingRight: space(4), paddingBottom: space(3.5), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  segmented: { height: 32 },
});
