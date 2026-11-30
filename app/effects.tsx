import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio, EQ_BANDS, ReverbPreset } from "../modules/echo-audio";
import { EQ_PRESETS, NORMAL_EFFECTS, usePlayer } from "../src/store/player";
import { Icon } from "../src/ui/components";
import { SidePanel } from "../src/ui/desktop/Panels";
import { useSheetDragLock } from "../src/ui/dragLock";
import { EqBand } from "../src/ui/EqBand";
import { Ruler } from "../src/ui/Ruler";
import { colors, radius, space, type, whiteAlpha, fontSize } from "../src/ui/theme";

const ROOMS: { label: string; preset: number }[] = [
  { label: "Otaq", preset: ReverbPreset.mediumRoom },
  { label: "Zal", preset: ReverbPreset.largeHall },
  { label: "Böyük zal", preset: ReverbPreset.largeHall2 },
  { label: "Plate", preset: ReverbPreset.plate },
  { label: "Kafedral", preset: ReverbPreset.cathedral },
];

function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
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

function Head({ title, hint, right, badge }: { title: string; hint?: string; right?: ReactNode; badge?: ReactNode }) {
  return (
    <View style={styles.headRow}>
      <View style={{ flex: 1 }}>
        <View style={styles.titleLine}>
          <Text style={styles.cardTitle}>{title}</Text>
          {badge}
        </View>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {right}
    </View>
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
  const nativeOnly = "Expo Go-da yoxdur: Echo-nun öz mühərrikindədir, IPA versiyasında açılır";

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="never"
      scrollEnabled={!dragging}
      bounces={false}
      alwaysBounceVertical={false}
      overScrollMode="never"
      contentContainerStyle={{ gap: space(3), paddingHorizontal: space(4), paddingBottom: insets.bottom + space(6) }}
    >
      <View style={styles.top}>
        <Text style={type.title}>Effektlər</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={styles.done}>Hazır</Text>
        </Pressable>
      </View>
        <Card>
          <Head title="Sürət" />
          <Ruler
            value={effects.rate}
            min={0.5}
            max={1.5}
            step={0.05}
            dragStep={0.01}
            neutral={1}
            format={(rate) => `x${rate.toFixed(2)}`}
            onChange={(rate) => set({ rate })}
          />
        </Card>

        <Card>
          <Head
            title="Səs tonu sürətə bağlı"
            hint={effects.linked ? "Plak kimi: yavaşlayanda səs qalınlaşır (slowed)" : "Sürət dəyişir, səs tonu eyni qalır"}
            right={<Toggle value={effects.linked} onChange={(linked) => set({ linked })} />}
          />
          {!effects.linked ? (
            hasPitch ? (
              <Ruler
                value={effects.semitones}
                min={-6}
                max={6}
                step={0.5}
                dragStep={0.1}
                neutral={0}
                format={(st) => `${st > 0 ? "+" : ""}${st.toFixed(1)} ton`}
                onChange={(semitones) => set({ semitones })}
              />
            ) : (
              <Text style={styles.hint}>Ayrıca səs tonu: {nativeOnly}</Text>
            )
          ) : null}
        </Card>

        <Card>
          <Head
            title="Yankı"
            hint={hasReverb ? "Atmosferik məkan və dərinlik" : nativeOnly}
            right={
              <Toggle
                disabled={!hasReverb}
                value={hasReverb && effects.reverb > 0}
                onChange={(on) => set({ reverb: on ? effects.reverb || 35 : 0 })}
              />
            }
          />
          {hasReverb && effects.reverb > 0 ? (
            <>
              <Ruler
                value={effects.reverb}
                min={0}
                max={100}
                step={5}
                dragStep={1}
                format={(mix) => `${Math.round(mix)}%`}
                onChange={(reverb) => set({ reverb: Math.max(1, reverb) })}
              />
              <View style={styles.grid}>
                {ROOMS.map((room) => (
                  <Pressable
                    key={room.preset}
                    onPress={() => set({ reverbPreset: room.preset })}
                    style={[styles.tile, effects.reverbPreset === room.preset && styles.tileOn]}
                  >
                    <Text style={[styles.tileText, effects.reverbPreset === room.preset && { color: colors.bg }]}>{room.label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
        </Card>

        <Card>
          <Head
            title="Ekvalayzer"
            hint={hasEq ? "Səsi tezlik zolaqlarına görə formalaşdır" : nativeOnly}
            right={<Toggle disabled={!hasEq} value={hasEq && effects.eqOn} onChange={(eqOn) => set({ eqOn })} />}
          />
          <View style={[styles.grid, !(hasEq && effects.eqOn) && { opacity: 0.4 }]} pointerEvents={hasEq && effects.eqOn ? "auto" : "none"}>
            {EQ_PRESETS.map((preset) => {
              const on = sameGains(effects.eq, preset.gains);
              return (
                <Pressable key={preset.id} onPress={() => set({ eq: preset.gains })} style={[styles.tile, on && styles.tileOn]}>
                  <Text style={[styles.tileText, on && { color: colors.bg }]}>{preset.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.bands}>
            {EQ_BANDS.map((frequency, i) => (
              <EqBand
                key={frequency}
                frequency={frequency}
                gain={effects.eq[i] ?? 0}
                disabled={!(hasEq && effects.eqOn)}
                onChange={(gain) => {
                  const eq = [...effects.eq];
                  eq[i] = gain;
                  set({ eq });
                }}
              />
            ))}
          </View>
        </Card>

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
  card: { backgroundColor: whiteAlpha(0.06), borderRadius: radius.lg, padding: space(4), gap: space(4) },
  headRow: { flexDirection: "row", alignItems: "center", gap: space(3) },
  titleLine: { flexDirection: "row", alignItems: "center", gap: space(1.5) },
  cardTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  hint: { color: colors.secondary, fontSize: fontSize.small, marginTop: 3, lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  tile: {
    width: "31.6%",
    height: 34,
    borderRadius: radius.sm + 2,
    backgroundColor: whiteAlpha(0.07),
    alignItems: "center",
    justifyContent: "center",
  },
  tileOn: { backgroundColor: colors.text },
  tileText: { color: colors.text, fontSize: fontSize.small, fontWeight: "700" },
  bands: { flexDirection: "row", justifyContent: "space-between", paddingTop: space(1) },
  reset: { flexDirection: "row", alignSelf: "center", alignItems: "center", gap: space(1.5), padding: space(2) },
  resetText: { color: colors.secondary, fontSize: fontSize.body, fontWeight: "600" },
});
