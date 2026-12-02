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
/** a gap this long between two synced lines starts a new stanza */
const STANZA_GAP_MS = 4500;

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
  const [open, setOpen] = useState(false);
  const expanded = open || value !== 0;

  if (!expanded) {
    return (
      <View style={styles.offsetRowRight}>
        <Pressable onPress={() => setOpen(true)} style={styles.syncToggle} hitSlop={6}>
          <Text style={styles.syncToggleText}>{t("lyrics.synced")}</Text>
        </Pressable>
      </View>
    );
  }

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
        onPress={() => {
          if (value !== 0) onChange(0);
          else setOpen(false);
        }}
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
              style={[
                styles.lineBox,
                // a long instrumental gap between two lines = a new stanza: let it breathe
                i > 0 && line.timeMs - lines[i - 1]!.timeMs >= STANZA_GAP_MS ? styles.stanza : null,
              ]}
            >
              <Text
                style={[
                  styles.line,
                  i === current
                    ? { fontSize: Math.round(font.size * 1.06), lineHeight: Math.round(font.line * 1.06) }
                    : { fontSize: font.size, lineHeight: font.line },
                  i === current
                    ? styles.active
                    : Math.abs(i - current) === 1
                      ? styles.near
                      : styles.far,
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
    paddingTop: space(12),
    paddingBottom: space(52),
  },
  lineBox: { marginBottom: 22 },
  stanza: { marginTop: 18 },
  line: { fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  active: { color: "#F5F5F7", fontWeight: "800", opacity: 1 },
  near: { opacity: 0.44 },
  far: { opacity: 0.2 },
  offsetRowRight: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: space(6),
    paddingTop: space(1),
  },
  syncToggle: {
    paddingHorizontal: space(3),
    height: 26,
    borderRadius: 13,
    backgroundColor: whiteAlpha(0.08),
    justifyContent: "center",
  },
  syncToggleText: {
    color: whiteAlpha(0.55),
    fontSize: fontSize.caption,
    fontWeight: "600",
  },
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
  plain: { color: whiteAlpha(0.85), fontWeight: "700" },
  source: {
    color: whiteAlpha(0.35),
    fontSize: fontSize.caption,
    marginTop: space(6),
  },
});
