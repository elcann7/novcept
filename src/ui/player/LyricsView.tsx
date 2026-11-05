import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { lyricsFor, activeLine, type Lyrics } from "../../services/lyrics";
import type { Track } from "../../services/types";
import { usePlayer } from "../../store/player";
import { colors, space } from "../theme";

export function useLyrics(track: Track | null) {
  const [state, setState] = useState<{ id: string | null; lyrics: Lyrics | null; loading: boolean }>({
    id: null,
    lyrics: null,
    loading: false,
  });
  useEffect(() => {
    if (!track) return;
    let alive = true;
    setState({ id: track.id, lyrics: null, loading: true });
    void lyricsFor(track).then((lyrics) => {
      if (alive) setState({ id: track.id, lyrics, loading: false });
    });
    return () => {
      alive = false;
    };
  }, [track?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.id === track?.id ? state : { id: null, lyrics: null, loading: true };
}

// apple music style: big bold lines, the sung one bright, the rest dimmed;
// it follows the song and a tap on a line jumps there
export function LyricsView({ track }: { track: Track }) {
  const { lyrics, loading } = useLyrics(track);
  const position = usePlayer((state) => state.position);
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  const [height, setHeight] = useState(0);
  const userScrolledAt = useRef(0);

  const lines = lyrics?.synced ?? null;
  // lines show a little early so the eye is there when the voice starts
  const current = useMemo(
    () => (lines ? activeLine(lines, position * 1000 + 250) : -1),
    [lines, position],
  );

  useEffect(() => {
    if (current < 0 || !height) return;
    if (Date.now() - userScrolledAt.current < 3500) return;
    const y = offsets.current[current];
    if (y === undefined) return;
    scroll.current?.scrollTo({ y: Math.max(0, y - height * 0.32), animated: true });
  }, [current, height]);

  if (loading)
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.secondary} />
      </View>
    );
  if (!lyrics || (!lines && !lyrics.plain))
    return (
      <View style={styles.center}>
        <Text style={styles.missing}>{lyrics?.instrumental ? "Instrumental ♪" : "Bu mahnı üçün söz tapılmadı"}</Text>
      </View>
    );

  return (
    <ScrollView
      ref={scroll}
      onLayout={(event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height)}
      onScrollBeginDrag={() => {
        userScrolledAt.current = Date.now();
      }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
    >
      {lines
        ? lines.map((line, i) => (
            <Pressable
              key={`${line.timeMs}-${i}`}
              onLayout={(event) => {
                offsets.current[i] = event.nativeEvent.layout.y;
              }}
              onPress={() => usePlayer.getState().seek(line.timeMs / 1000)}
            >
              <Text
                style={[
                  styles.line,
                  i === current ? styles.active : i < current ? styles.past : styles.future,
                ]}
              >
                {line.text || "♪"}
              </Text>
            </Pressable>
          ))
        : <Text style={[styles.line, styles.plain]}>{lyrics.plain}</Text>}
      <Text style={styles.source}>Sözlər: LRCLIB</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  missing: { color: "rgba(255,255,255,0.6)", fontSize: 17, fontWeight: "600" },
  content: { paddingHorizontal: space(6), paddingTop: space(6), paddingBottom: space(40) },
  line: { fontSize: 30, lineHeight: 38, fontWeight: "800", letterSpacing: -0.4, marginBottom: space(4.5) },
  active: { color: colors.text },
  past: { color: "rgba(255,255,255,0.28)" },
  future: { color: "rgba(255,255,255,0.4)" },
  plain: { color: "rgba(255,255,255,0.85)", fontSize: 22, lineHeight: 32, fontWeight: "700" },
  source: { color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: space(6) },
});
