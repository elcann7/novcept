import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { colors } from "./theme";
import { useSettings } from "../store/settings";

/** the user's photo, or their initial on `elevated` */
export function Avatar({ size }: { size: number }) {
  const name = useSettings((state) => state.displayName);
  const uri = useSettings((state) => state.avatarUri);
  return (
    <View style={[styles.root, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{(name.trim()[0] ?? "E").toUpperCase()}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  letter: { color: colors.text, fontWeight: "700" },
});
