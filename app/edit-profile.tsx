import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { CenterCard } from "../src/ui/desktop/Panels";
import { colors, fontSize, radius, space, type, whiteAlpha } from "../src/ui/theme";
import { useSettings } from "../src/store/settings";

/** copies the picked photo into the app's document folder (the picker's cache is cleaned by the system) */
function keepPhoto(uri: string): string {
  if (Platform.OS === "web") return uri;
  try {
    const dir = new Directory(Paths.document, "profile");
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const target = new File(dir, `avatar-${Date.now()}.jpg`);
    new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

function dropPhoto(uri: string | null) {
  if (!uri || Platform.OS === "web") return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // nothing to clean
  }
}

export default function EditProfileScreen() {
  return (
    <CenterCard width={460}>
      <EditProfileContent />
    </CenterCard>
  );
}

function EditProfileContent() {
  const insets = useSafeAreaInsets();
  const saved = useSettings.getState();
  const [name, setName] = useState(saved.displayName);
  const [handle, setHandle] = useState(saved.handle);
  const [photo, setPhoto] = useState<string | null>(saved.avatarUri);

  const pick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0].uri);
    } catch {
      // permission refused or picker closed
    }
  };

  const done = () => {
    const current = useSettings.getState();
    let avatarUri = photo;
    if (photo !== current.avatarUri) {
      if (photo) avatarUri = keepPhoto(photo);
      dropPhoto(current.avatarUri);
    }
    current.set({
      displayName: name.trim() || current.displayName,
      handle: handle.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase() || current.handle,
      avatarUri,
    });
    router.back();
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: space(5), paddingTop: space(6), paddingBottom: insets.bottom + space(6) }}
    >
      <View style={styles.top}>
        <Text style={type.title}>Profili redaktə et</Text>
        <Pressable onPress={done} hitSlop={10}>
          <Text style={styles.done}>Hazır</Text>
        </Pressable>
      </View>

      <View style={styles.photoBlock}>
        <Pressable onPress={pick} accessibilityLabel="Şəkli dəyiş" style={styles.photo}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Text style={styles.letter}>{(name.trim()[0] ?? "E").toUpperCase()}</Text>
          )}
        </Pressable>
        <View style={styles.photoActions}>
          <Pressable onPress={pick} hitSlop={8}>
            <Text style={styles.link}>{photo ? "Şəkli dəyiş" : "Şəkil seç"}</Text>
          </Pressable>
          {photo ? (
            <Pressable onPress={() => setPhoto(null)} hitSlop={8}>
              <Text style={[styles.link, { color: colors.secondary }]}>Şəkli sil</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Text style={styles.label}>Ad</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        style={styles.input}
        maxLength={32}
        returnKeyType="next"
        placeholderTextColor={colors.tertiary}
      />
      <Text style={styles.label}>İstifadəçi adı</Text>
      <View style={styles.input}>
        <Text style={styles.at}>@</Text>
        <TextInput
          value={handle}
          onChangeText={(text) => setHandle(text.replace(/[^\w.]/g, "").toLowerCase())}
          style={styles.handle}
          maxLength={24}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={done}
          placeholderTextColor={colors.tertiary}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space(6) },
  done: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  photoBlock: { alignItems: "center", gap: space(3), marginBottom: space(6) },
  photo: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  letter: { color: colors.text, fontSize: 40, fontWeight: "700" },
  photoActions: { flexDirection: "row", gap: space(5) },
  link: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  label: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "600", marginBottom: space(2), marginTop: space(2) },
  input: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    borderRadius: radius.lg,
    paddingHorizontal: space(4),
    backgroundColor: whiteAlpha(0.07),
    color: colors.text,
    fontSize: fontSize.md,
    marginBottom: space(3),
  },
  at: { color: colors.secondary, fontSize: fontSize.md, marginRight: 2 },
  handle: { flex: 1, color: colors.text, fontSize: fontSize.md, height: 48 },
});
