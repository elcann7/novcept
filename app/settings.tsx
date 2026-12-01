import { Logo } from "../src/ui/Logo";
import { useMemo, type ComponentType, type ReactNode } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import Constants from "expo-constants";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Directory, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio } from "../modules/echo-audio";
import { Icon, IconButton } from "../src/ui/components";
import { colors, radius, space, type, fontSize, screenBg } from "../src/ui/theme";
import { useSettings, type LyricsSize } from "../src/store/settings";
import { useLibrary } from "../src/store/library";
import { useMixes } from "../src/store/mixes";
import { useForYou } from "../src/store/forYou";
import { writeJson } from "../src/store/storage";
import { usePicks } from "../src/store/picks";
import { confirmSignOut, openSignIn, useAccount } from "../src/backend/account";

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
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.elevated }]}>
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{title}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        {right ?? (onPress ? <Icon name="chevron-forward" size={18} color={colors.tertiary} /> : null)}
      </View>
    </Pressable>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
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

const SIZES: { id: LyricsSize; label: string }[] = [
  { id: "small", label: "Kiçik" },
  { id: "medium", label: "Orta" },
  { id: "large", label: "Böyük" },
];

const formatBytes = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

function confirm(title: string, body: string, action: () => void) {
  if (Platform.OS === "web") {
    action();
    return;
  }
  Alert.alert(title, body, [
    { text: "Ləğv et", style: "cancel" },
    { text: "Sil", style: "destructive", onPress: action },
  ]);
}

export default function SettingsScreen() {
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
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label="Back" />
        <Text style={styles.heading}>Ayarlar</Text>
        <View style={{ width: 38 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space(10) }}>
        {account.enabled && account.ready ? (
          <Group title="Hesab">
            {account.signedIn ? (
              <Row
                title={account.email ?? ""}
                last
                right={
                  <Pressable onPress={confirmSignOut} hitSlop={10}>
                    <Text style={styles.signOut}>Çıxış</Text>
                  </Pressable>
                }
              />
            ) : (
              <Row title="Hesaba daxil ol" onPress={openSignIn} last />
            )}
          </Group>
        ) : null}

        <Group title="Çalma">
          <Row
            title="Avtomatik radio"
            detail="Növbə bitəndə zövqünə uyğun mahnılarla davam et"
            right={<Toggle value={settings.radio} onChange={(radio) => settings.set({ radio })} />}
          />
          <Row
            title="Mahnılar arası keçid"
            detail={settings.crossfade ? `Növbəti mahnı ${settings.crossfade} saniyə əvvəldən qarışır` : "Kəsik keçid"}
            last
          />
          <View style={styles.fadeRow}>
            <SegmentedControl
              values={FADES.map((seconds) => (seconds ? `${seconds} s` : "Yox"))}
              selectedIndex={Math.max(0, FADES.indexOf(settings.crossfade))}
              onChange={(event) => settings.set({ crossfade: FADES[event.nativeEvent.selectedSegmentIndex] ?? 0 })}
              appearance="dark"
              style={styles.segmented}
            />
          </View>
          <Row
            title="Effektləri yadda saxla"
            detail="Sürət, yankı və ekvalayzer növbəti açılışda da qalsın"
            right={<Toggle value={settings.keepEffects} onChange={(keepEffects) => settings.set({ keepEffects })} />}
            last
          />
        </Group>

        <Group title="Sözlər">
          <Row
            title="Yazı ölçüsü"
            last
            right={
              <SegmentedControl
                values={SIZES.map((size) => size.label)}
                selectedIndex={Math.max(0, SIZES.findIndex((size) => size.id === settings.lyricsSize))}
                onChange={(event) => settings.set({ lyricsSize: SIZES[event.nativeEvent.selectedSegmentIndex]?.id ?? "medium" })}
                appearance="dark"
                style={[styles.segmented, { width: 190 }]}
              />
            }
          />
        </Group>

        <Group title="Görünüş">
          <Row
            title="Hərəkətli fon"
            detail="Mahnının rəngləri arxa fonda yavaş axır"
            right={<Toggle value={settings.ambientMotion} onChange={(ambientMotion) => settings.set({ ambientMotion })} />}
            last
          />
        </Group>

        <Group title="Zövq">
          <Row
            title="Zövqünü yenilə"
            detail={pickedCount ? `${pickedCount} sənətçi seçilib` : undefined}
            onPress={() => router.push("/onboarding")}
            last
          />
        </Group>

        <Group title="Yaddaş">
          <Row
            title="Yükləmələr"
            detail={`${Object.keys(downloads).length} mahnı · ${formatBytes(downloadBytes)}`}
            right={
              Object.keys(downloads).length ? (
                <Pressable
                  onPress={() =>
                    confirm("Yükləmələri sil", "Telefondakı bütün yüklənmiş mahnılar silinəcək.", () =>
                      Object.keys(downloads).forEach((id) => useLibrary.getState().removeDownload(id)),
                    )
                  }
                >
                  <Text style={styles.danger}>Sil</Text>
                </Pressable>
              ) : undefined
            }
          />
          <Row
            title="Keşi təmizlə"
            detail="Dinlədikcə saxlanan müvəqqəti fayllar"
            onPress={() => confirm("Keşi təmizlə", "Müvəqqəti səs faylları silinəcək.", clearCache)}
          />
          <Row
            title="Bəyənmədiklərim"
            detail={`${dislikedCount} mahnı`}
            right={
              dislikedCount ? (
                <Pressable
                  onPress={() =>
                    confirm("Bəyənmədiklərini sıfırla", "Bu mahnılar yenidən təkliflərdə çıxa bilər.", () => {
                      writeJson("library.disliked", {});
                      writeJson("library.artistDislikes", {});
                      writeJson("library.avoid", {});
                      useLibrary.setState((state) => ({ disliked: {}, artistDislikes: {}, avoid: {}, tasteVersion: state.tasteVersion + 1 }));
                    })
                  }
                >
                  <Text style={styles.danger}>Sıfırla</Text>
                </Pressable>
              ) : undefined
            }
          />
          <Row
            title="Dinləmə tarixçəsini sil"
            detail="Mikslər də silinəcək, yenidən dinlədikcə qurulacaq"
            onPress={() =>
              confirm("Tarixçəni sil", "Son dinlənilənlər və axtarışlar silinəcək.", () => {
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

        <Group title="Haqqında">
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
            title="Səs mühərriki"
            detail={native ? "Novcept mühərriki: yankı və səs tonu açıqdır" : "Expo Go: yankı IPA versiyasında açılır"}
          />
          <Row title="Mənbələr" detail="Musiqi: YouTube Music · Sözlər: LRCLIB" last />
        </Group>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(2), paddingBottom: space(2) },
  heading: { color: colors.text, fontSize: fontSize.headline, fontWeight: "600" },
  group: { marginTop: space(6), paddingHorizontal: space(4) },
  groupTitle: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "400", textTransform: "uppercase", letterSpacing: 0.2, marginBottom: space(1.5), marginLeft: space(4) },
  card: { backgroundColor: colors.surface, borderRadius: radius.md + 2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space(4) },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 48, paddingVertical: space(3), paddingRight: space(4) },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowTitle: { color: colors.text, fontSize: fontSize.md, letterSpacing: -0.2 },
  detail: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2 },
  value: { color: colors.secondary, fontSize: fontSize.body },
  danger: { color: colors.danger, fontSize: fontSize.body, fontWeight: "600" },
  signOut: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  fadeRow: { marginLeft: space(4), paddingRight: space(4), paddingBottom: space(3.5), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  segmented: { height: 32 },
});
