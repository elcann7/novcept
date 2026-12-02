import { ScrollView, StyleSheet, Text as SystemText, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconButton } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { colors, radius, space, type, screenBg, whiteAlpha } from "../src/ui/theme";
import { LANGUAGES, deviceLanguage, setLanguage, useLanguage, useT, type Code } from "../src/i18n";

// the language picker: "System (...)" first, then every language under its own name
export default function LanguageScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const selected = useLanguage((state) => state.language);
  const device = LANGUAGES.find((language) => language.code === deviceLanguage())!;

  const rows: { id: Code | "system"; name: string; systemFont?: boolean }[] = [
    { id: "system", name: t("language.system", { name: device.name }), systemFont: device.systemFont },
    ...LANGUAGES.map((language) => ({ id: language.code, name: language.name, systemFont: language.systemFont })),
  ];

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label={t("common.back")} haptic="select" />
      </View>
      <Text style={styles.heading}>{t("language.title")}</Text>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space(10) }}>
        <View style={styles.card}>
          {rows.map((row, i) => {
            const on = row.id === selected;
            return (
              <Press
                key={row.id}
                scale={1}
                haptic="select"
                onPress={() => setLanguage(row.id)}
                baseColor={colors.surface}
                hoverColor={whiteAlpha(0.06)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={styles.row}
              >
                <View style={[styles.rowBody, i < rows.length - 1 && styles.divider]}>
                  {/* the names are in scripts our typefaces do not carry: the platform font draws them */}
                  <SystemText style={[styles.name, on && { fontWeight: "700" }]} numberOfLines={1}>
                    {row.name}
                  </SystemText>
                  {on ? <Icon name="checkmark" size={20} /> : null}
                </View>
              </Press>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(2) },
  heading: { ...type.largeTitle, paddingHorizontal: space(4), marginTop: space(1), marginBottom: space(2) },
  card: { marginHorizontal: space(4), marginTop: space(4), backgroundColor: colors.surface, borderRadius: radius.md + 2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingStart: space(4) },
  rowBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 52, paddingVertical: space(3), paddingEnd: space(4) },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  name: { ...type.body, fontSize: 16, flex: 1, color: colors.text, textAlign: "left", writingDirection: "ltr" },
});
