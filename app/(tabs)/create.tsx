import { useState } from "react";
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { detectService, importPlaylist } from "../../src/services/importer";
import { Icon } from "../../src/ui/components";
import { Press } from "../../src/ui/Press";
import { PlaylistCover } from "../../src/ui/PlaylistCover";
import { ProfileButton } from "../../src/ui/ProfileButton";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { colors, radius, space, type, screenBg, whiteAlpha } from "../../src/ui/theme";
import { usePlaylists } from "../../src/store/playlists";

const SERVICE_NAME = { spotify: "Spotify", apple: "Apple Music", youtube: "YouTube" } as const;

// "create": a new playlist, or one brought over from spotify / apple music / youtube
export default function CreateScreen() {
  const insets = useSafeAreaInsets();
  const playlists = usePlaylists((state) => state.playlists);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const service = detectService(link);

  const create = () => {
    Keyboard.dismiss();
    const playlist = usePlaylists.getState().create(name);
    setName("");
    router.push(`/playlist/${playlist.id}`);
  };

  const run = async () => {
    if (!link.trim()) return;
    Keyboard.dismiss();
    setMessage(null);
    setProgress({ done: 0, total: 0 });
    try {
      const result = await importPlaylist(link, (done, total) => setProgress({ done, total }));
      if (!result.tracks.length) throw new Error("bu playlistdə mahnı tapılmadı");
      const playlist = usePlaylists.getState().create(result.name, result.tracks, result.service);
      setLink("");
      setMessage(
        result.missing.length
          ? `${result.tracks.length} mahnı gəldi, ${result.missing.length} mahnı YouTube Music-də tapılmadı`
          : `${result.tracks.length} mahnı gəldi`,
      );
      router.push(`/playlist/${playlist.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setProgress(null);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + space(2), paddingBottom: BOTTOM_SPACE }}
    >
      <View style={styles.header}>
        <ProfileButton size={36} />
        <Text style={type.largeTitle}>Yarat</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={[styles.icon, { backgroundColor: colors.elevated }]}>
            <Icon name="musical-notes" size={22} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.headline}>Yeni playlist</Text>
            <Text style={type.subhead}>Mahnıları menyudakı “Playlistə əlavə et” ilə yığ</Text>
          </View>
        </View>
        <View style={styles.inputRow}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Playlistin adı"
            placeholderTextColor={colors.secondary}
            style={styles.input}
            returnKeyType="done"
            onSubmitEditing={create}
          />
          <Press scale="button" haptic="success" onPress={create} baseColor={colors.text} hoverColor="#E6E6E6" style={styles.button}>
            <Text style={styles.buttonText}>Yarat</Text>
          </Press>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={[styles.icon, { backgroundColor: colors.elevated }]}>
            <Icon name="link" size={22} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.headline}>Linkdən gətir</Text>
            <Text style={type.subhead}>Spotify, Apple Music və ya YouTube playlistinin linkini yapışdır</Text>
          </View>
        </View>
        <TextInput
          value={link}
          onChangeText={setLink}
          placeholder="https://open.spotify.com/playlist/…"
          placeholderTextColor={colors.secondary}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { marginTop: space(3) }]}
          returnKeyType="go"
          onSubmitEditing={() => void run()}
        />
        <Press
          scale="button"
          haptic="success"
          disabled={!service || Boolean(progress)}
          onPress={() => void run()}
          baseColor={colors.text}
          hoverColor="#E6E6E6"
          style={styles.wide}
        >
          {progress ? (
            <>
              <ActivityIndicator color={colors.bg} />
              <Text style={styles.buttonText}>
                {progress.total ? `Mahnılar tapılır… ${progress.done}/${progress.total}` : "Playlist oxunur…"}
              </Text>
            </>
          ) : (
            <Text style={styles.buttonText}>{service ? `${SERVICE_NAME[service]} playlistini gətir` : "Gətir"}</Text>
          )}
        </Press>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>

      {playlists.length ? (
        <>
          <Text style={[type.title, styles.section]}>Sənin playlistlərin</Text>
          {playlists.map((playlist) => (
            <Press
              key={playlist.id}
              scale="row"
              haptic="select"
              onPress={() => router.push(`/playlist/${playlist.id}`)}
              hoverColor={whiteAlpha(0.06)}
              style={styles.row}
            >
              <PlaylistCover playlist={playlist} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong} numberOfLines={1}>
                  {playlist.name}
                </Text>
                <Text style={type.subhead}>
                  Playlist · {playlist.tracks.length} mahnı{playlist.source ? ` · ${SERVICE_NAME[playlist.source]}` : ""}
                </Text>
              </View>
            </Press>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  header: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), marginBottom: space(4) },
  card: { marginHorizontal: space(4), marginBottom: space(4), padding: space(4), borderRadius: radius.lg, backgroundColor: colors.surface },
  cardHead: { flexDirection: "row", alignItems: "center", gap: space(3) },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  inputRow: { flexDirection: "row", gap: space(2), marginTop: space(3) },
  input: { flex: 1, minHeight: 44, borderRadius: radius.md, paddingHorizontal: space(3), ...type.body, backgroundColor: colors.elevated },
  button: { height: 44, paddingHorizontal: space(5), borderRadius: radius.md, backgroundColor: colors.text, justifyContent: "center" },
  wide: { flexDirection: "row", gap: space(2), height: 46, marginTop: space(3), borderRadius: radius.pill, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
  buttonText: { ...type.bodyStrong, color: colors.bg, fontWeight: "700" },
  message: { ...type.subhead, fontSize: 13, marginTop: space(3), textAlign: "center" },
  section: { paddingHorizontal: space(4), marginTop: space(4), marginBottom: space(3) },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), marginHorizontal: space(2), paddingHorizontal: space(2), paddingVertical: space(2), borderRadius: radius.md },
});
