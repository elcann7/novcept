import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { Image } from "expo-image";
import { colors, fonts } from "./theme";
import { Icon } from "./components";
import { useSettings } from "../store/settings";

/** the user's photo, or their initial (a person glyph while the name is empty) on `elevated` */
export function Avatar({ size }: { size: number }) {
  const name = useSettings((state) => state.displayName);
  const uri = useSettings((state) => state.avatarUri);
  return (
    <View style={[styles.root, { width: size, height: size, borderRadius: Math.round(size * 0.26) }]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : name.trim() ? (
        <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{name.trim()[0]!.toUpperCase()}</Text>
      ) : (
        <Icon name="person" size={size * 0.46} color={colors.tertiary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  letter: { color: colors.text, fontFamily: fonts.display, fontWeight: "700" },
});
