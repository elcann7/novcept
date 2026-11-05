import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EchoAudio, ReverbPreset } from "../../../modules/echo-audio";
import {
  EFFECT_PRESETS,
  NORMAL_EFFECTS,
  usePlayer,
  type Effects,
} from "../../store/player";
import { Chip } from "../components";
import { Slider } from "../Slider";
import { colors, radius, space, type } from "../theme";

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
  (a.reverb === 0 || a.reverbPreset === b.reverbPreset) &&
  (a.linked || Math.abs(a.semitones - b.semitones) < 0.05);

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text style={type.headline}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
      {children}
    </View>
  );
}

// slowed + reverb, nightcore, concert hall... the effects of the native engine
export function EffectsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const effects = usePlayer((state) => state.effects);
  const set = usePlayer((state) => state.setEffects);
  const insets = useSafeAreaInsets();
  const { reverb: hasReverb, pitch: separatePitch } = EchoAudio.capabilities;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space(4) }]}>
        <View style={styles.grabber} />
        <View style={styles.head}>
          <Text style={type.title}>Effektlər</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>Hazır</Text>
          </Pressable>
        </View>
        <View style={styles.body}>
          <ScrollView
            horizontal
            style={styles.chips}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presets}
          >
            {EFFECT_PRESETS.filter(
              (preset) => hasReverb || preset.effects.reverb === 0,
            ).map((preset) => (
              <Chip
                key={preset.id}
                label={preset.label}
                active={same(effects, preset.effects)}
                onPress={() => set(preset.effects)}
              />
            ))}
          </ScrollView>

          <Row label="Sürət" value={`x${effects.rate.toFixed(2)}`}>
            <Slider
              value={effects.rate}
              min={0.5}
              max={1.5}
              color={colors.accent}
              onCommit={(rate) => set({ rate: Math.round(rate * 20) / 20 })}
            />
          </Row>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={type.headline}>Səs tonu sürətə bağlı</Text>
              <Text style={type.subhead}>
                {effects.linked
                  ? "Plak kimi: yavaşlayanda səs qalınlaşır (slowed)"
                  : "Sürət dəyişir, səs tonu eyni qalır"}
              </Text>
            </View>
            <Switch
              value={effects.linked}
              onValueChange={(linked) => set({ linked })}
              trackColor={{ true: colors.accent, false: colors.elevated }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={colors.elevated}
            />
          </View>

          {!effects.linked && separatePitch ? (
            <Row
              label="Səs tonu"
              value={`${effects.semitones > 0 ? "+" : ""}${effects.semitones.toFixed(1)}`}
            >
              <Slider
                value={effects.semitones}
                min={-6}
                max={6}
                color={colors.accent}
                onCommit={(value) =>
                  set({ semitones: Math.round(value * 2) / 2 })
                }
              />
            </Row>
          ) : null}

          {hasReverb ? (
            <>
              <Row
                label="Yankı"
                value={
                  effects.reverb > 0 ? `${Math.round(effects.reverb)}%` : "Yox"
                }
              >
                <Slider
                  value={effects.reverb}
                  min={0}
                  max={100}
                  color={colors.accent}
                  onCommit={(reverb) => set({ reverb: Math.round(reverb) })}
                />
              </Row>
              <ScrollView
                horizontal
                style={styles.chips}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presets}
              >
                {ROOMS.map((room) => (
                  <Chip
                    key={room.preset}
                    label={room.label}
                    active={effects.reverbPreset === room.preset}
                    onPress={() =>
                      set({
                        reverbPreset: room.preset,
                        reverb: effects.reverb || 30,
                      })
                    }
                  />
                ))}
              </ScrollView>
            </>
          ) : (
            <View style={styles.note}>
              <Text style={type.headline}>Yankı</Text>
              <Text style={type.subhead}>
                Expo Go-da yoxdur: yankı və ayrıca səs tonu Echo-nun öz səs
                mühərrikindədir, IPA versiyasında açılır.
              </Text>
            </View>
          )}

          <Pressable onPress={() => set(NORMAL_EFFECTS)} style={styles.reset}>
            <Text style={styles.resetText}>Sıfırla</Text>
          </Pressable>
        </View>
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
    maxHeight: "85%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space(2),
    paddingHorizontal: space(5),
  },
  grabber: {
    alignSelf: "center",
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginBottom: space(3),
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: space(3),
  },
  done: { color: colors.accent, fontSize: 16, fontWeight: "700" },
  body: { width: "100%" },
  // chips scroll sideways inside the sheet; they never widen it
  chips: { flexGrow: 0, marginHorizontal: -space(5) },
  presets: {
    gap: space(2),
    paddingVertical: space(2),
    paddingHorizontal: space(5),
  },
  row: { marginTop: space(4) },
  rowHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  value: {
    color: colors.secondary,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginTop: space(5),
  },
  note: {
    marginTop: space(5),
    padding: space(4),
    borderRadius: radius.lg,
    backgroundColor: colors.elevated,
    gap: space(1),
  },
  reset: { alignSelf: "center", marginTop: space(5), padding: space(2) },
  resetText: { color: colors.secondary, fontSize: 15, fontWeight: "600" },
});
