import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio, EQ_BANDS, ReverbPreset } from "../modules/echo-audio";
import { EQ_PRESETS, NORMAL_EFFECTS, usePlayer } from "../src/store/player";
import { Icon } from "../src/ui/components";
import { SidePanel } from "../src/ui/desktop/Panels";
import { useSheetDragLock } from "../src/ui/dragLock";
import { EffectSlider } from "../src/ui/EffectSlider";
import { EqCurve } from "../src/ui/EqCurve";
import { colors, radius, space, type, whiteAlpha, fontSize } from "../src/ui/theme";

const ROOMS: { label: string; preset: number }[] = [
  { label: "Otaq", preset: ReverbPreset.mediumRoom },
  { label: "Zal", preset: ReverbPreset.largeHall },
  { label: "Böyük zal", preset: ReverbPreset.largeHall2 },
  { label: "Plate", preset: ReverbPreset.plate },
  { label: "Kafedral", preset: ReverbPreset.cathedral },
];

function Section({ children, first }: { children: ReactNode; first?: boolean }) {
  return <View style={[styles.section, !first && styles.divided]}>{children}</View>;
}

function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ true: colors.accent, false: whiteAlpha(0.14) }}
      thumbColor={value ? colors.bg : colors.secondary}
      {...({ activeThumbColor: colors.bg } as object)}
      ios_backgroundColor={whiteAlpha(0.14)}
    />
  );
}

/** a labelled row: the name on the left, the value (or a switch) on the right */
function Row({ title, hint, value, changed, onValuePress, right }: { title: string; hint?: string; value?: string; changed?: boolean; onValuePress?: () => void; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {value !== undefined ? (
        <Pressable onPress={onValuePress} disabled={!onValuePress} hitSlop={10}>
          <Text style={[styles.value, changed && { color: colors.text }]}>{value}</Text>
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const sameGains = (a: number[], b: number[]) => a.every((gain, i) => Math.abs(gain - (b[i] ?? 0)) < 0.01);

// speed, pitch, reverb and equalizer of the echo engine. a native sheet, so it
// opens over the player and closes with it.
function EffectsContent() {
  const effects = usePlayer((state) => state.effects);
  const set = usePlayer((state) => state.setEffects);
  const insets = useSafeAreaInsets();
  // no sheet swipe / scroll while a slider is under the finger
  const dragging = useSheetDragLock();
  const { reverb: hasReverb, pitch: hasPitch, equalizer: hasEq } = EchoAudio.capabilities;
  const nativeOnly = "Expo Go-da yoxdur: Novcept-in öz mühərrikindədir, IPA versiyasında açılır";

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="never"
      scrollEnabled={!dragging}
      bounces={false}
      alwaysBounceVertical={false}
      overScrollMode="never"
      contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: insets.bottom + space(6) }}
    >
      <View style={styles.top}>
        <Text style={type.title}>Effektlər</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={styles.done}>Hazır</Text>
        </Pressable>
      </View>

      <Section first>
        <Row title="Sürət" value={`x${effects.rate.toFixed(2)}`} changed={Math.abs(effects.rate - 1) > 0.001} onValuePress={() => set({ rate: 1 })} />
        <EffectSlider label="Sürət" value={effects.rate} min={0.5} max={1.5} step={0.01} neutral={1} onChange={(rate) => set({ rate })} />
      </Section>

      <Section>
        <Row
          title="Səs tonu sürətə bağlı"
          hint={effects.linked ? "Plak kimi: yavaşlayanda səs qalınlaşır (slowed)" : "Sürət dəyişir, səs tonu eyni qalır"}
          right={<Toggle value={effects.linked} onChange={(linked) => set({ linked })} />}
        />
        {!effects.linked ? (
          hasPitch ? (
            <>
              <Row
                title="Ton"
                value={`${effects.semitones > 0 ? "+" : ""}${effects.semitones.toFixed(1)} ton`}
                changed={Math.abs(effects.semitones) > 0.01}
                onValuePress={() => set({ semitones: 0 })}
              />
              <EffectSlider label="Ton" value={effects.semitones} min={-6} max={6} step={0.1} neutral={0} onChange={(semitones) => set({ semitones })} />
            </>
          ) : (
            <Text style={styles.hint}>Ayrıca səs tonu: {nativeOnly}</Text>
          )
        ) : null}
      </Section>

      <Section>
        <Row
          title="Yankı"
          hint={hasReverb ? "Atmosferik məkan və dərinlik" : nativeOnly}
          right={<Toggle disabled={!hasReverb} value={hasReverb && effects.reverb > 0} onChange={(on) => set({ reverb: on ? effects.reverb || 35 : 0 })} />}
        />
        {hasReverb && effects.reverb > 0 ? (
          <>
            <Row title="Miqdar" value={`${Math.round(effects.reverb)}%`} />
            <EffectSlider label="Yankı miqdarı" value={effects.reverb} min={0} max={100} step={1} onChange={(reverb) => set({ reverb: Math.max(1, reverb) })} />
            <View style={styles.chips}>
              {ROOMS.map((room) => (
                <Chip key={room.preset} label={room.label} on={effects.reverbPreset === room.preset} onPress={() => set({ reverbPreset: room.preset })} />
              ))}
            </View>
          </>
        ) : null}
      </Section>

      <Section>
        <Row
          title="Ekvalayzer"
          hint={hasEq ? undefined : nativeOnly}
          right={<Toggle disabled={!hasEq} value={hasEq && effects.eqOn} onChange={(eqOn) => set({ eqOn })} />}
        />
        <View style={!(hasEq && effects.eqOn) && { opacity: 0.4 }} pointerEvents={hasEq && effects.eqOn ? "auto" : "none"}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets} style={styles.presetBleed}>
            {EQ_PRESETS.map((preset) => (
              <Chip key={preset.id} label={preset.label} on={sameGains(effects.eq, preset.gains)} onPress={() => set({ eq: preset.gains })} />
            ))}
          </ScrollView>
        </View>
        <EqCurve bands={EQ_BANDS} gains={effects.eq} disabled={!(hasEq && effects.eqOn)} onChange={(eq) => set({ eq })} />
      </Section>

      <Pressable onPress={() => set(NORMAL_EFFECTS)} style={styles.reset}>
        <Icon name="refresh" size={16} color={colors.secondary} />
        <Text style={styles.resetText}>Hamısını sıfırla</Text>
      </Pressable>
    </ScrollView>
  );
}

export default function EffectsScreen() {
  return (
    // a native sheet is its own touch root: gestures need a handler root inside it
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SidePanel>
        <EffectsContent />
      </SidePanel>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(1), paddingTop: space(6), paddingBottom: space(1) },
  done: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  section: { paddingVertical: space(3.5), paddingHorizontal: space(1), gap: space(2) },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", gap: space(3) },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
  hint: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2, lineHeight: 18 },
  value: { color: colors.secondary, fontSize: fontSize.md, fontWeight: "600", fontVariant: ["tabular-nums"] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2), paddingTop: space(1) },
  presets: { gap: space(2), paddingHorizontal: space(1) },
  presetBleed: { marginHorizontal: -space(5), paddingHorizontal: space(4), flexGrow: 0 },
  chip: { height: 34, paddingHorizontal: space(3.5), borderRadius: radius.pill, backgroundColor: whiteAlpha(0.08), alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: fontSize.small, fontWeight: "600" },
  reset: { flexDirection: "row", alignSelf: "center", alignItems: "center", gap: space(1.5), padding: space(2) },
  resetText: { color: colors.secondary, fontSize: fontSize.body, fontWeight: "600" },
});
