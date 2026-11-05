import { useMemo, type ReactNode } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { Directory, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio } from "../modules/echo-audio";
import { Icon, IconButton, type IconName } from "../src/ui/components";
import { colors, radius, space, type } from "../src/ui/theme";
import { useSettings, type LyricsSize } from "../src/store/settings";
import { useLibrary } from "../src/store/library";
import { useMixes } from "../src/store/mixes";
import { writeJson } from "../src/store/storage";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  tint = colors.accent,
  title,
  detail,
  right,
  onPress,
  last,
}: {
  icon: IconName;
  tint?: string;
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.elevated }]}>
      <View style={[styles.badge, { backgroundColor: tint }]}>
        <Icon name={icon} size={17} color="#fff" />
      </View>
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}>
          <Text style={type.body}>{title}</Text>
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
      thumbColor="#fff"
      {...({ activeThumbColor: "#fff" } as object)}
      ios_backgroundColor={colors.elevated}
    />
  );
}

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
  const downloadBytes = useMemo(() => Object.values(downloads).reduce((sum, d) => sum + d.bytes, 0), [downloads]);
  const native = EchoAudio.capabilities.reverb && Platform.OS === "ios";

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
        <Text style={type.headline}>Ayarlar</Text>
        <View style={{ width: 38 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space(10) }}>
        <Group title="Çalma">
          <Row
            icon="radio"
            title="Avtomatik radio"
            detail="Növbə bitəndə zövqünə uyğun mahnılarla davam et"
            right={<Toggle value={settings.radio} onChange={(radio) => settings.set({ radio })} />}
          />
          <Row
            icon="shuffle"
            tint="#0EA5E9"
            title="Mahnılar arası keçid"
            detail={settings.crossfade ? `Növbəti mahnı ${settings.crossfade} saniyə əvvəldən qarışır` : "Kəsik keçid"}
          />
          <View style={styles.fadeRow}>
            {FADES.map((seconds) => (
              <Pressable
                key={seconds}
                onPress={() => settings.set({ crossfade: seconds })}
                style={[styles.segmentItem, styles.fadeItem, settings.crossfade === seconds && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, settings.crossfade === seconds && { color: colors.bg }]}>
                  {seconds ? `${seconds} san` : "Yox"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Row
            icon="color-wand"
            tint="#8B5CF6"
            title="Effektləri yadda saxla"
            detail="Slowed, yankı və s. növbəti açılışda da qalsın"
            right={<Toggle value={settings.keepEffects} onChange={(keepEffects) => settings.set({ keepEffects })} />}
            last
          />
        </Group>

        <Group title="Sözlər">
          <Row
            icon="text"
            tint="#F59E0B"
            title="Yazı ölçüsü"
            last
            right={
              <View style={styles.segment}>
                {SIZES.map((size) => (
                  <Pressable
                    key={size.id}
                    onPress={() => settings.set({ lyricsSize: size.id })}
                    style={[styles.segmentItem, settings.lyricsSize === size.id && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, settings.lyricsSize === size.id && { color: colors.bg }]}>{size.label}</Text>
                  </Pressable>
                ))}
              </View>
            }
          />
        </Group>

        <Group title="Görünüş">
          <Row
            icon="sparkles"
            tint="#EC4899"
            title="Hərəkətli fon"
            detail="Mahnının rəngləri arxa fonda yavaş axır"
            right={<Toggle value={settings.ambientMotion} onChange={(ambientMotion) => settings.set({ ambientMotion })} />}
            last
          />
        </Group>

        <Group title="Yaddaş">
          <Row
            icon="arrow-down-circle"
            tint={colors.success}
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
            icon="albums"
            tint="#64748B"
            title="Keşi təmizlə"
            detail="Dinlədikcə saxlanan müvəqqəti fayllar"
            onPress={() => confirm("Keşi təmizlə", "Müvəqqəti səs faylları silinəcək.", clearCache)}
          />
          <Row
            icon="time"
            tint="#64748B"
            title="Dinləmə tarixçəsini sil"
            detail="Mikslər də sıfırdan qurulacaq"
            onPress={() =>
              confirm("Tarixçəni sil", "Son dinlənilənlər və axtarışlar silinəcək.", () => {
                writeJson("library.recent", []);
                writeJson("search.history", []);
                useLibrary.setState({ recent: [] });
                void useMixes.getState().refresh(true);
              })
            }
            last
          />
        </Group>

        <Group title="Haqqında">
          <Row icon="information-circle" tint="#3B82F6" title="Versiya" right={<Text style={styles.value}>{Constants.expoConfig?.version ?? "1.0"}</Text>} />
          <Row
            icon="pulse"
            tint="#3B82F6"
            title="Səs mühərriki"
            detail={native ? "Echo mühərriki: yankı və səs tonu açıqdır" : "Expo Go: yankı IPA versiyasında açılır"}
          />
          <Row icon="musical-notes" tint="#3B82F6" title="Mənbələr" detail="Musiqi: YouTube Music · Sözlər: LRCLIB" last />
        </Group>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(2), paddingBottom: space(2) },
  group: { marginTop: space(6), paddingHorizontal: space(4) },
  groupTitle: { color: colors.secondary, fontSize: 13, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: space(2), marginLeft: space(1) },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space(3.5) },
  badge: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3.5), paddingRight: space(3.5), marginLeft: space(3) },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  detail: { color: colors.secondary, fontSize: 13, marginTop: 2 },
  value: { color: colors.secondary, fontSize: 15 },
  danger: { color: "#F87171", fontSize: 15, fontWeight: "600" },
  fadeRow: { flexDirection: "row", gap: space(1.5), paddingHorizontal: space(3.5), paddingBottom: space(3), marginLeft: space(10.5) },
  fadeItem: { flex: 1, alignItems: "center", backgroundColor: colors.elevated },
  segment: { flexDirection: "row", backgroundColor: colors.elevated, borderRadius: radius.pill, padding: 3 },
  segmentItem: { paddingHorizontal: space(2.5), paddingVertical: space(1.5), borderRadius: radius.pill },
  segmentActive: { backgroundColor: colors.text },
  segmentText: { color: colors.text, fontSize: 12.5, fontWeight: "700" },
});
