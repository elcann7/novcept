import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { Text } from "../Text";
import { useT } from "../../i18n";
import { lyricsFor, activeLine, type Lyrics } from "../../services/lyrics";
import type { Track } from "../../services/types";
import { usePlayer } from "../../store/player";
import { useSettings, type LyricsSize } from "../../store/settings";
import { readJson, writeJson } from "../../store/storage";
import { colors, space, whiteAlpha, fontSize } from "../theme";

const FONT: Record<LyricsSize, { size: number; line: number }> = {
  small: { size: 24, line: 31 },
  medium: { size: 30, line: 38 },
  large: { size: 36, line: 44 },
};
/** lines show a hair early so the eye is there when the voice starts */
const LEAD_MS = 200;

export function useLyrics(track: Track | null) {
  const [state, setState] = useState<{
    id: string | null;
    lyrics: Lyrics | null;
    loading: boolean;
  }>({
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
  return state.id === track?.id
    ? state
    : { id: null, lyrics: null, loading: true };
}

// per-song timing fix, in ms: positive shows the lines later, negative earlier
const OFFSETS_KEY = "lyrics.offsets";
const offsets = readJson<Record<string, number>>(OFFSETS_KEY, {});

function useOffset(trackId: string): [number, (ms: number) => void] {
  const [value, setValue] = useState(offsets[trackId] ?? 0);
  useEffect(() => setValue(offsets[trackId] ?? 0), [trackId]);
  const update = (ms: number) => {
    const next = Math.max(-10000, Math.min(10000, Math.round(ms / 100) * 100));
    if (next === 0) delete offsets[trackId];
    else offsets[trackId] = next;
    writeJson(OFFSETS_KEY, offsets);
    setValue(next);
  };
  return [value, update];
}

function OffsetBar({
  value,
  onChange,
}: {
  value: number;
  onChange: (ms: number) => void;
}) {
  const t = useT();
  const step = (delta: number, label: string) => (
    <Pressable
      onPress={() => onChange(value + delta)}
      style={styles.offsetButton}
      hitSlop={4}
    >
      <Text style={styles.offsetText}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.offsetBar}>
      {step(-500, "−0.5")}
      {step(-100, "−0.1")}
      <Pressable
        onPress={() => onChange(0)}
        style={[styles.offsetValue, value !== 0 && styles.offsetActive]}
      >
        <Text style={[styles.offsetText, value !== 0 && { color: colors.bg }]}>
          {value === 0
            ? t("lyrics.synced")
            : t("common.sec", { n: `${value > 0 ? "+" : ""}${(value / 1000).toFixed(1)}` })}
        </Text>
      </Pressable>
      {step(100, "+0.1")}
      {step(500, "+0.5")}
    </View>
  );
}

// apple music style: big bold lines, the sung one bright (word by word), the rest
// dimmed; it follows the song and a tap on a line jumps there
export function LyricsView({ track }: { track: Track }) {
  const t = useT();
  const { lyrics, loading } = useLyrics(track);
  const position = usePlayer((state) => state.position);
  const [offset, setOffset] = useOffset(track.id);
  const font = FONT[useSettings((state) => state.lyricsSize)];
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  const [height, setHeight] = useState(0);
  const userScrolledAt = useRef(0);

  const lines = lyrics?.synced ?? null;
  const current = useMemo(
    () => (lines ? activeLine(lines, position * 1000 + LEAD_MS - offset) : -1),
    [lines, position, offset],
  );

  useEffect(() => {
    if (current < 0 || !height) return;
    if (Date.now() - userScrolledAt.current < 3500) return;
    const y = offsets.current[current];
    if (y === undefined) return;
    scroll.current?.scrollTo({
      y: Math.max(0, y - height * 0.3),
      animated: true,
    });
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
        <Text style={styles.missing}>
          {lyrics?.instrumental
            ? `${t("common.instrumental")} ♪`
            : t("lyrics.none")}
        </Text>
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      {lines ? <OffsetBar value={offset} onChange={setOffset} /> : null}
      <ScrollView
        ref={scroll}
        onLayout={(event: LayoutChangeEvent) =>
          setHeight(event.nativeEvent.layout.height)
        }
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
              onPress={() =>
                usePlayer
                  .getState()
                  .seek(Math.max(0, (line.timeMs + offset) / 1000))
              }
              style={styles.lineBox}
            >
              <Text
                style={[
                  styles.line,
                  { fontSize: font.size, lineHeight: font.line },
                  i === current
                    ? styles.active
                    : i < current
                      ? styles.past
                      : styles.future,
                ]}
              >
                {line.text || "♪"}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text
            style={[
              styles.plain,
              { fontSize: font.size * 0.72, lineHeight: font.line * 0.82 },
            ]}
          >
            {lyrics.plain}
          </Text>
        )}
        <Text style={styles.source}>
          {t("lyrics.credit")}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  missing: { color: whiteAlpha(0.6), fontSize: fontSize.headline, fontWeight: "600" },
  content: {
    paddingHorizontal: space(6),
    paddingTop: space(6),
    paddingBottom: space(40),
  },
  lineBox: { marginBottom: space(4.5) },
  line: { fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  active: { color: colors.text },
  offsetBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space(2),
    paddingTop: space(1),
    paddingBottom: space(2),
  },
  offsetButton: {
    paddingHorizontal: space(3),
    height: 30,
    borderRadius: 15,
    backgroundColor: whiteAlpha(0.12),
    justifyContent: "center",
  },
  offsetValue: {
    paddingHorizontal: space(3.5),
    height: 30,
    borderRadius: 15,
    backgroundColor: whiteAlpha(0.18),
    justifyContent: "center",
    minWidth: 84,
    alignItems: "center",
  },
  offsetActive: { backgroundColor: colors.text },
  offsetText: {
    color: colors.text,
    fontSize: fontSize.small,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  past: { color: whiteAlpha(0.28) },
  future: { color: whiteAlpha(0.38) },
  plain: { color: whiteAlpha(0.85), fontWeight: "700" },
  source: {
    color: whiteAlpha(0.35),
    fontSize: fontSize.caption,
    marginTop: space(6),
  },
});
