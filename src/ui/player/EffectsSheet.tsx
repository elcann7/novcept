import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio, ReverbPreset } from "../../../modules/echo-audio";
import { EFFECT_PRESETS, NORMAL_EFFECTS, usePlayer, type Effects } from "../../store/player";
import { Icon } from "../components";
import { Ruler } from "../Ruler";
import { colors, radius, space, type } from "../theme";

const SPEEDS = [0.8, 0.85, 0.9, 1, 1.15, 1.25];

const ROOMS: { label: string; preset: number }[] = [
  { label: "Otaq", preset: ReverbPreset.mediumRoom },
  { label: "Zal", preset: ReverbPreset.largeHall },
  { label: "Böyük zal", preset: ReverbPreset.largeHall2 },
  { label: "Plate", preset: ReverbPreset.plate },
  { label: "Kafedral", preset: ReverbPreset.cathedral },
];

const same = (a: Effects, b: Effects) =>
  Math.abs(a.rate - b.rate) < 0.001 &&
  a.linked === b.linked &&
  Math.abs(a.reverb - b.reverb) < 0.5 &&
  (a.reverb === 0 || a.reverbPreset === b.reverbPreset);

function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Toggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: colors.accent, false: "rgba(255,255,255,0.14)" }}
      thumbColor="#fff"
      {...({ activeThumbColor: "#fff" } as object)}
      ios_backgroundColor="rgba(255,255,255,0.14)"
    />
  );
}

function Segments<T extends string | number>({
  items,
  active,
  onPick,
}: {
  items: { label: string; value: T }[];
  active: T | null;
  onPick: (value: T) => void;
}) {
  return (
    <View style={styles.segments}>
      {items.map((item) => (
        <Pressable
          key={String(item.value)}
          onPress={() => onPick(item.value)}
          style={[styles.segment, active === item.value && styles.segmentOn]}
        >
          <Text style={[styles.segmentText, active === item.value && { color: colors.bg }]} numberOfLines={1}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// slowed + reverb, nightcore, concert hall: the effects of the echo engine
export function EffectsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const effects = usePlayer((state) => state.effects);
  const set = usePlayer((state) => state.setEffects);
  const insets = useSafeAreaInsets();
  const { reverb: hasReverb, pitch: hasPitch } = EchoAudio.capabilities;
  const presets = EFFECT_PRESETS.filter((preset) => hasReverb || preset.effects.reverb === 0);
  const activePreset = presets.find((preset) => same(effects, preset.effects))?.id ?? null;
  const speedPreset = SPEEDS.find((speed) => Math.abs(speed - effects.rate) < 0.001) ?? null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space(3) }]}>
        <View style={styles.grabber} />
        <View style={styles.head}>
          <Text style={type.title}>Effektlər</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>Hazır</Text>
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingBottom: space(2) }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll} contentContainerStyle={styles.presets}>
            {presets.map((preset) => (
              <Pressable
                key={preset.id}
                onPress={() => set(preset.effects)}
                style={[styles.preset, activePreset === preset.id && styles.presetOn]}
              >
                <Text style={[styles.presetText, activePreset === preset.id && { color: colors.bg }]}>{preset.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <Card>
            <Text style={styles.cardTitle}>Sürət</Text>
            <Segments
              items={SPEEDS.map((speed) => ({ label: `x${speed}`, value: speed }))}
              active={speedPreset}
              onPick={(rate) => set({ rate })}
            />
            <Ruler
              value={effects.rate}
              min={0.5}
              max={1.5}
              step={0.05}
              neutral={1}
              format={(rate) => `x${rate.toFixed(2)}`}
              onChange={(rate) => set({ rate })}
            />
          </Card>

          <Card>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Səs tonu sürətə bağlı</Text>
                <Text style={styles.hint}>
                  {effects.linked ? "Plak kimi: yavaşlayanda səs qalınlaşır (slowed)" : "Sürət dəyişir, səs tonu eyni qalır"}
                </Text>
              </View>
              <Toggle value={effects.linked} onChange={(linked) => set({ linked })} />
            </View>
            {!effects.linked && hasPitch ? (
              <View style={{ marginTop: space(4) }}>
                <Text style={styles.cardTitle}>Səs tonu</Text>
                <Ruler
                  value={effects.semitones}
                  min={-6}
                  max={6}
                  step={0.5}
                  neutral={0}
                  format={(st) => `${st > 0 ? "+" : ""}${st.toFixed(1)} ton`}
                  onChange={(semitones) => set({ semitones })}
                />
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.titleLine}>
                  <Text style={styles.cardTitle}>Yankı</Text>
                  <Icon name="sparkles" size={14} color="#FBBF24" />
                </View>
                <Text style={styles.hint}>
                  {hasReverb ? "Atmosferik məkan və dərinlik" : "Expo Go-da yoxdur: Echo-nun öz mühərrikindədir, IPA versiyasında açılır"}
                </Text>
              </View>
              <Toggle
                value={hasReverb && effects.reverb > 0}
                onChange={(on) => hasReverb && set({ reverb: on ? effects.reverb || 35 : 0 })}
              />
            </View>
            {hasReverb && effects.reverb > 0 ? (
              <View style={{ gap: space(3), marginTop: space(4) }}>
                <Ruler
                  value={effects.reverb}
                  min={0}
                  max={100}
                  step={5}
                  format={(mix) => `${Math.round(mix)}%`}
                  onChange={(reverb) => set({ reverb: Math.max(5, reverb) })}
                />
                <Segments
                  items={ROOMS.map((room) => ({ label: room.label, value: room.preset }))}
                  active={effects.reverbPreset}
                  onPick={(reverbPreset) => set({ reverbPreset })}
                />
              </View>
            ) : null}
          </Card>

          <Pressable onPress={() => set(NORMAL_EFFECTS)} style={styles.reset}>
            <Icon name="refresh" size={16} color={colors.secondary} />
            <Text style={styles.resetText}>Sıfırla</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    maxHeight: "88%",
    backgroundColor: "#121216",
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space(2),
    paddingHorizontal: space(4),
  },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.2)", marginBottom: space(3) },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space(3), paddingHorizontal: space(1) },
  done: { color: colors.accent, fontSize: 16, fontWeight: "700" },
  presetScroll: { flexGrow: 0, marginHorizontal: -space(4) },
  presets: { gap: space(2), paddingHorizontal: space(4) },
  preset: { paddingHorizontal: space(4), height: 36, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.08)", justifyContent: "center" },
  presetOn: { backgroundColor: colors.text },
  presetText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  card: { backgroundColor: "rgba(255,255,255,0.05)", borderRadius: radius.lg, padding: space(4), gap: space(3) },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  titleLine: { flexDirection: "row", alignItems: "center", gap: space(1.5) },
  hint: { color: colors.secondary, fontSize: 13, marginTop: 3, lineHeight: 18 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: space(3) },
  segments: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.06)", borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, height: 32, borderRadius: radius.sm + 2, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.text },
  segmentText: { color: colors.secondary, fontSize: 12.5, fontWeight: "700" },
  reset: { flexDirection: "row", alignSelf: "center", alignItems: "center", gap: space(1.5), padding: space(2) },
  resetText: { color: colors.secondary, fontSize: 15, fontWeight: "600" },
});
