import { StyleSheet, View } from "react-native";
import { Press } from "../src/ui/Press";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../src/ui/components";
import { CenterCard } from "../src/ui/desktop/Panels";
import { colors, radius, space, type, whiteAlpha } from "../src/ui/theme";
import { NOVELTY_LABEL } from "../src/services/wave";
import { useT } from "../src/i18n";
import { useSettings, type WaveNovelty } from "../src/store/settings";

const LEVELS: WaveNovelty[] = ["known", "balanced", "fresh"];

// the dial of Dalga: how much of it is artists you have not heard yet
export default function WaveTuneScreen() {
  return (
    <CenterCard width={460}>
      <Content />
    </CenterCard>
  );
}

function Content() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const value = useSettings((state) => state.waveNovelty);
  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + space(4) }]}>
      <Text style={[type.title, styles.title]}>{t("wave.name")}</Text>
      {LEVELS.map((level) => {
        const on = level === value;
        return (
          <Press scale="row"
            key={level}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              useSettings.getState().set({ waveNovelty: level });
              router.back();
            }}
            haptic="select"
            hoverColor={whiteAlpha(0.06)}
            style={styles.row}
          >
            <View style={{ flex: 1 }}>
              <Text style={type.headline}>{t(NOVELTY_LABEL[level].title)}</Text>
              <Text style={[type.subhead, styles.note]}>{t("wave.note", { percent: NOVELTY_LABEL[level].percent })}</Text>
            </View>
            {on ? <Icon name="checkmark" size={22} /> : null}
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingTop: space(6) },
  title: { paddingHorizontal: space(5), marginBottom: space(3) },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(5), paddingVertical: space(3.5), borderRadius: radius.md },
  note: { marginTop: 2 },
});
