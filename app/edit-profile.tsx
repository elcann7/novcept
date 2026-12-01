import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { Press } from "../src/ui/Press";
import { Text, TextInput } from "../src/ui/Text";
import { router } from "expo-router";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { CenterCard } from "../src/ui/desktop/Panels";
import { colors, fontSize, radius, space, type, whiteAlpha } from "../src/ui/theme";
import { useSettings } from "../src/store/settings";
import { useAuth } from "../src/backend/auth";
import { supabase } from "../src/backend/supabase";
import { syncEngine } from "../src/backend/sync/runtime";
import { Icon } from "../src/ui/components";
import { useT } from "../src/i18n";

const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;

/** is the handle used by someone else? null = could not tell (offline, signed out, private profile): the cloud's answer on sync is final */
async function handleTaken(handle: string, uid: string): Promise<boolean | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from("profiles").select("id").eq("handle", handle).neq("id", uid).limit(1);
    if (error) return null;
    return (data?.length ?? 0) > 0;
  } catch {
    return null;
  }
}

const clean = (text: string) => text.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase();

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
  const t = useT();
  const insets = useSafeAreaInsets();
  const saved = useSettings.getState();
  const [name, setName] = useState(saved.displayName);
  const uid = useAuth((state) => state.userId);
  // a handle the cloud refused earlier comes back here, so the message has a place to be
  const rejected = syncEngine()?.handleRejected ?? null;
  const [handle, setHandle] = useState(rejected ?? saved.handle);
  const [taken, setTaken] = useState<string | null>(rejected);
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

  const value = clean(handle);
  const invalid = value !== "" && !HANDLE_RE.test(value);
  const changed = value !== "" && value !== saved.handle;
  const problem = invalid ? t("editProfile.invalid") : taken !== null && taken === value ? t("editProfile.taken") : null;

  // while typing: ask the cloud (only for a signed-in user and a valid, changed handle)
  useEffect(() => {
    if (!uid || !changed || invalid || taken === value) return;
    let stale = false;
    const timer = setTimeout(() => {
      void handleTaken(value, uid).then((isTaken) => {
        if (!stale && isTaken) setTaken(value);
      });
    }, 450);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [uid, value, changed, invalid, taken]);

  const done = async () => {
    if (invalid || problem) return;
    if (uid && changed) {
      const isTaken = await handleTaken(value, uid);
      if (isTaken) return setTaken(value);
    }
    const current = useSettings.getState();
    let avatarUri = photo;
    if (photo !== current.avatarUri) {
      if (photo) avatarUri = keepPhoto(photo);
      dropPhoto(current.avatarUri);
    }
    current.set({
      displayName: name.trim() || current.displayName,
      handle: value || current.handle,
      avatarUri,
    });
    syncEngine()?.clearHandleRejected();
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
        <Text style={type.title}>{t("editProfile.title")}</Text>
        <Press scale="button" onPress={() => void done()} hitSlop={10} style={invalid || problem ? { opacity: 0.35 } : null}>
          <Text style={styles.done}>{t("common.done")}</Text>
        </Press>
      </View>

      <View style={styles.photoBlock}>
        <Press scale="button" onPress={pick} accessibilityLabel={t("editProfile.changePhoto")} style={styles.photo}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            name.trim() ? <Text style={styles.letter}>{name.trim()[0]!.toUpperCase()}</Text> : <Icon name="person" size={40} color={colors.tertiary} />
          )}
        </Press>
        <View style={styles.photoActions}>
          <Press scale="button" onPress={pick} hitSlop={8}>
            <Text style={styles.link}>{photo ? t("editProfile.changePhoto") : t("editProfile.choosePhoto")}</Text>
          </Press>
          {photo ? (
            <Press scale="button" onPress={() => setPhoto(null)} hitSlop={8}>
              <Text style={[styles.link, { color: colors.secondary }]}>{t("editProfile.removePhoto")}</Text>
            </Press>
          ) : null}
        </View>
      </View>

      <Text style={styles.label}>{t("editProfile.name")}</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        style={styles.input}
        maxLength={32}
        returnKeyType="next"
        placeholderTextColor={colors.tertiary}
      />
      <Text style={styles.label}>{t("editProfile.username")}</Text>
      <View style={[styles.input, problem ? styles.inputError : null]}>
        <Text style={styles.at}>@</Text>
        <TextInput
          value={handle}
          onChangeText={(text) => setHandle(text.replace(/[^\w.]/g, "").toLowerCase())}
          style={styles.handle}
          maxLength={21}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => void done()}
          placeholderTextColor={colors.tertiary}
        />
      </View>
      <Text style={styles.error}>{problem ?? " "}</Text>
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
  inputError: { borderWidth: 1.5, borderColor: colors.danger },
  error: { color: colors.danger, fontSize: fontSize.small, minHeight: 18, marginTop: -space(1) },
  at: { color: colors.secondary, fontSize: fontSize.md, marginRight: 2 },
  handle: { flex: 1, color: colors.text, fontSize: fontSize.md, height: 48, ...({ outlineStyle: "none" } as object) },
});
