import { memo, useEffect, useMemo, useRef, useState } from "react";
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
import { lyricsFor, activeLine, type LyricLine, type Lyrics } from "../../services/lyrics";
import type { Track } from "../../services/types";
import { usePlayer } from "../../store/player";
import { useSettings, type LyricsSize } from "../../store/settings";
import { colors, space } from "../theme";

const FONT: Record<LyricsSize, { size: number; line: number }> = {
  small: { size: 24, line: 31 },
  medium: { size: 30, line: 38 },
  large: { size: 36, line: 44 },
};
/** lines show a hair early so the eye is there when the voice starts */
const LEAD_MS = 200;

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

/**
 * the player reports its position four times a second; between reports the
 * position is extrapolated at the playback rate so the words move smoothly
 */
function useSmoothPositionMs(active: boolean): number {
  const [now, setNow] = useState(0);
  const anchor = useRef({ position: usePlayer.getState().position, at: Date.now() });
  useEffect(
    () =>
      usePlayer.subscribe((state, prev) => {
        if (state.position !== prev.position) anchor.current = { position: state.position, at: Date.now() };
      }),
    [],
  );
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last > 33) {
        last = time;
        const { playing, effects } = usePlayer.getState();
        const { position, at } = anchor.current;
        setNow((position + (playing ? ((Date.now() - at) / 1000) * effects.rate : 0)) * 1000);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return now;
}

/** how long a line is actually sung: lrc only marks starts, gaps can be long */
function sungDuration(line: LyricLine, next?: LyricLine): number {
  const gap = next ? next.timeMs - line.timeMs : 4000;
  const guess = Math.max(1200, line.text.length * 75);
  return Math.max(400, Math.min(gap - 150, guess));
}

// the line being sung, lit word by word (karaoke)
const ActiveLine = memo(function ActiveLine({
  line,
  next,
  font,
  wordByWord,
}: {
  line: LyricLine;
  next?: LyricLine;
  font: { size: number; line: number };
  wordByWord: boolean;
}) {
  const position = useSmoothPositionMs(wordByWord);
  const words = useMemo(() => line.text.split(/(\s+)/).filter(Boolean), [line.text]);
  const total = words.reduce((sum, word) => sum + (word.trim() ? word.length : 0), 0) || 1;
  const progress = wordByWord
    ? Math.max(0, Math.min(1, (position + LEAD_MS - line.timeMs) / sungDuration(line, next)))
    : 1;

  let done = 0;
  return (
    <Text style={[styles.line, { fontSize: font.size, lineHeight: font.line }]}>
      {words.map((word, i) => {
        if (!word.trim()) return word;
        const start = done / total;
        done += word.length;
        const end = done / total;
        const lit = progress >= end ? 1 : progress <= start ? 0 : (progress - start) / (end - start);
        return (
          <Text key={i} style={{ color: `rgba(255,255,255,${0.38 + 0.62 * lit})` }}>
            {word}
          </Text>
        );
      })}
    </Text>
  );
});

// apple music style: big bold lines, the sung one bright (word by word), the rest
// dimmed; it follows the song and a tap on a line jumps there
export function LyricsView({ track }: { track: Track }) {
  const { lyrics, loading } = useLyrics(track);
  const position = usePlayer((state) => state.position);
  const wordByWord = useSettings((state) => state.wordByWord);
  const font = FONT[useSettings((state) => state.lyricsSize)];
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  const [height, setHeight] = useState(0);
  const userScrolledAt = useRef(0);

  const lines = lyrics?.synced ?? null;
  const current = useMemo(() => (lines ? activeLine(lines, position * 1000 + LEAD_MS) : -1), [lines, position]);

  useEffect(() => {
    if (current < 0 || !height) return;
    if (Date.now() - userScrolledAt.current < 3500) return;
    const y = offsets.current[current];
    if (y === undefined) return;
    scroll.current?.scrollTo({ y: Math.max(0, y - height * 0.3), animated: true });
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
      {lines ? (
        lines.map((line, i) => (
          <Pressable
            key={`${line.timeMs}-${i}`}
            onLayout={(event) => {
              offsets.current[i] = event.nativeEvent.layout.y;
            }}
            onPress={() => usePlayer.getState().seek(line.timeMs / 1000)}
            style={styles.lineBox}
          >
            {i === current ? (
              <ActiveLine line={line} next={lines[i + 1]} font={font} wordByWord={wordByWord} />
            ) : (
              <Text
                style={[
                  styles.line,
                  { fontSize: font.size, lineHeight: font.line },
                  i < current ? styles.past : styles.future,
                ]}
              >
                {line.text || "♪"}
              </Text>
            )}
          </Pressable>
        ))
      ) : (
        <Text style={[styles.plain, { fontSize: font.size * 0.72, lineHeight: font.line * 0.82 }]}>{lyrics.plain}</Text>
      )}
      <Text style={styles.source}>Sözlər: LRCLIB</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  missing: { color: "rgba(255,255,255,0.6)", fontSize: 17, fontWeight: "600" },
  content: { paddingHorizontal: space(6), paddingTop: space(6), paddingBottom: space(40) },
  lineBox: { marginBottom: space(4.5) },
  line: { fontWeight: "800", letterSpacing: -0.4, color: colors.text },
  past: { color: "rgba(255,255,255,0.28)" },
  future: { color: "rgba(255,255,255,0.38)" },
  plain: { color: "rgba(255,255,255,0.85)", fontWeight: "700" },
  source: { color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: space(6) },
});
