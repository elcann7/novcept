import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Download,
  Heart,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, LiquidGlass, SpringPressable, usePalette } from "./NovceptKit";
import { PixelMosaicBackdrop } from "./PixelMosaicBackdrop";
import { useTrackActionSheet } from "./TrackRow";
import { ActionSheetModal, FxSheet } from "./Overlays";
import { formatTime, waveformForTrack } from "../theme/tokens";
import { findActiveLyricIndex } from "../services/lyrics";
import type { Track } from "../types/music";

const { width: SCREEN_W } = Dimensions.get("window");

/** Isolated waveform scrubber — ONLY this small view re-renders on playback position ticks. */
const WaveformScrubber = React.memo(function WaveformScrubber({ track }: { track?: Track }) {
  const p = usePalette();
  const position = useAppStore((s) => s.position);
  const duration = useAppStore((s) => s.duration);
  const bestParts = useAppStore((s) => s.bestParts);
  const peakWindow = useAppStore((s) => s.peakWindow);
  const seekTo = useAppStore((s) => s.seekTo);

  const [waveWidth, setWaveWidth] = useState(SCREEN_W - 56);
  const [scrubPos, setScrubPos] = useState<number | null>(null);
  const scrubRef = useRef<number | null>(null);

  const bars = useMemo(
    () => waveformForTrack(track?.id || "novcept", 52, peakWindow, duration || track?.durationS || 200),
    [track?.id, peakWindow, duration, track?.durationS],
  );

  const shownPos = scrubPos ?? position;
  const progress = duration > 0 ? Math.max(0, Math.min(1, shownPos / duration)) : 0;

  const previewFromX = (locationX: number) => {
    if (duration <= 0 || waveWidth <= 0) return;
    const ratio = Math.max(0, Math.min(1, locationX / waveWidth));
    const sec = ratio * duration;
    scrubRef.current = sec;
    setScrubPos(sec);
  };

  const commitScrub = () => {
    const target = scrubRef.current;
    scrubRef.current = null;
    setScrubPos(null);
    if (target !== null) seekTo(target);
  };

  return (
    <View style={styles.waveSection}>
      <View
        onLayout={(e) => setWaveWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => previewFromX(e.nativeEvent.locationX)}
        onResponderMove={(e) => previewFromX(e.nativeEvent.locationX)}
        onResponderRelease={commitScrub}
        onResponderTerminate={commitScrub}
        style={styles.waveBars}
      >
        {bars.map((h, i) => {
          const ratio = i / bars.length;
          const played = ratio <= progress;
          const inPeak =
            bestParts &&
            peakWindow &&
            duration > 0 &&
            ratio * duration >= peakWindow.start &&
            ratio * duration <= peakWindow.end;
          return (
            <View
              key={i}
              pointerEvents="none"
              style={[
                styles.waveBar,
                {
                  height: `${h}%`,
                  backgroundColor: played
                    ? p.accent
                    : inPeak
                      ? "rgba(255,255,255,0.38)"
                      : "rgba(255,255,255,0.2)",
                },
              ]}
            />
          );
        })}
      </View>
      <View style={styles.timeRow}>
        <Text style={[styles.timeText, { color: p.text2 }]}>{formatTime(shownPos)}</Text>
        <Text style={[styles.timeText, { color: p.text2 }]}>{formatTime(duration)}</Text>
      </View>
    </View>
  );
});

const WaveLyricLine = React.memo(function WaveLyricLine({
  index,
  text,
  timeS,
  activeIdx,
  waveTick,
  waveDelta,
  stanzaGap,
  fontSize,
  color,
  onLayoutY,
  onPress,
}: {
  index: number;
  text: string;
  timeS: number;
  activeIdx: number;
  waveTick: number;
  waveDelta: number;
  stanzaGap: boolean;
  fontSize: number;
  color: string;
  onLayoutY: (i: number, y: number) => void;
  onPress: (timeS: number) => void;
}) {
  const isActive = index === activeIdx;
  const dist = activeIdx >= 0 ? Math.abs(index - activeIdx) : index;
  const targetOpacity = isActive ? 1 : dist === 1 ? 0.54 : dist === 2 ? 0.34 : 0.2;

  const ty = useRef(new Animated.Value(0)).current;
  const sc = useRef(new Animated.Value(isActive ? 1.035 : 1)).current;
  const op = useRef(new Animated.Value(targetOpacity)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(sc, {
        toValue: isActive ? 1.035 : 1,
        duration: 580,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(op, {
        toValue: targetOpacity,
        duration: 560,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    ]).start();
  }, [isActive, targetOpacity, sc, op]);

  useEffect(() => {
    if (waveTick === 0 || Math.abs(waveDelta) < 2) return;
    const rel = index - activeIdx;
    if (Math.abs(rel) > 10) return;
    const absRel = Math.abs(rel);
    const leading = (rel < 0 && waveDelta > 0) || (rel > 0 && waveDelta < 0);
    // Exact Liner cascading wave-glide physics (cubic-bezier 0.86, 0, 0.2, 1)
    const initialOffset = leading ? -waveDelta * 0.12 : waveDelta * Math.min(0.62, 0.22 + absRel * 0.075);
    const duration = leading
      ? 750 + Math.min(absRel, 6) * 20
      : 750 + Math.log(absRel + 2) * 80 + (absRel + 1) * 20;

    ty.setValue(initialOffset);
    Animated.timing(ty, {
      toValue: 0,
      duration,
      easing: Easing.bezier(0.86, 0, 0.2, 1),
      useNativeDriver: true,
    }).start();
  }, [waveTick, waveDelta, activeIdx, index, ty]);

  return (
    <Animated.View
      onLayout={(e) => onLayoutY(index, e.nativeEvent.layout.y)}
      style={{
        paddingTop: stanzaGap ? 22 : 10,
        paddingBottom: 6,
        paddingLeft: 4,
        paddingRight: 16,
        opacity: op,
        transformOrigin: "left center",
        transform: [{ translateY: ty }, { scale: sc }],
      }}
    >
      <Pressable onPress={() => onPress(timeS)}>
        <Text
          style={{
            fontSize,
            fontWeight: "800",
            lineHeight: fontSize * 1.28,
            letterSpacing: -0.4,
            color,
          }}
        >
          {text || "· · ·"}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/** Isolated synced lyrics view — subscribes to position only while Lyrics tab is active. */
const LyricsTabView = React.memo(function LyricsTabView({ track }: { track?: Track }) {
  const p = usePalette();
  const position = useAppStore((s) => s.position);
  const lyrics = useAppStore((s) => s.lyrics);
  const lyricsLoading = useAppStore((s) => s.lyricsLoading);
  const lyricsOffsetS = useAppStore((s) => s.lyricsOffsetS);
  const lyricsSize = useAppStore((s) => s.lyricsSize);
  const playbackRate = useAppStore((s) => s.effects.rate);
  const setLyricsOffsetS = useAppStore((s) => s.setLyricsOffsetS);
  const seekTo = useAppStore((s) => s.seekTo);

  const lyricsRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const lineYRef = useRef<Record<number, number>>({});
  const prevIdxRef = useRef<number>(-1);
  const userScrollingUntilRef = useRef<number>(0);
  const [wave, setWave] = useState({ tick: 0, delta: 0 });
  const lyricFontSize = lyricsSize === "small" ? 20 : lyricsSize === "large" ? 28 : 24;

  const activeLyricIdx = useMemo(() => {
    if (!lyrics?.synced?.length) return -1;
    return findActiveLyricIndex(lyrics.synced, position, lyricsOffsetS);
  }, [lyrics, position, lyricsOffsetS]);

  // Anticipate scroll 450ms ahead (matching PC & Liner SCROLL_TIME_OFFSET_MS)
  const scrollLyricIdx = useMemo(() => {
    if (!lyrics?.synced?.length) return -1;
    const rate = playbackRate > 0.25 && playbackRate <= 3 ? playbackRate : 1;
    return findActiveLyricIndex(lyrics.synced, position + 0.45 * rate, lyricsOffsetS);
  }, [lyrics, position, lyricsOffsetS, playbackRate]);

  useEffect(() => {
    if (scrollLyricIdx < 0) return;
    const prev = prevIdxRef.current;
    prevIdxRef.current = scrollLyricIdx;
    if (Date.now() < userScrollingUntilRef.current) return;
    const y = lineYRef.current[scrollLyricIdx];
    const prevY = prev >= 0 ? lineYRef.current[prev] : undefined;
    if (typeof y === "number") {
      lyricsRef.current?.scrollTo({ y: Math.max(0, y - 165), animated: true });
    }
    if (prev >= 0 && prev !== scrollLyricIdx) {
      const rawDelta = typeof y === "number" && typeof prevY === "number" ? y - prevY : (scrollLyricIdx - prev) * 44;
      const clamped = Math.max(-72, Math.min(72, rawDelta));
      setWave((w) => ({ tick: w.tick + 1, delta: clamped }));
    }
  }, [scrollLyricIdx]);

  useEffect(() => {
    lineYRef.current = {};
    prevIdxRef.current = -1;
    userScrollingUntilRef.current = 0;
    setWave({ tick: 0, delta: 0 });
  }, [track?.id]);

  const onLayoutY = useRef((i: number, y: number) => {
    lineYRef.current[i] = y;
  }).current;
  const onPressLine = useRef((timeS: number) => {
    userScrollingUntilRef.current = 0;
    useAppStore.getState().seekTo(Math.max(0, timeS + useAppStore.getState().lyricsOffsetS));
  }).current;

  return (
    <View style={styles.tabBody}>
      <View style={styles.lyricsHeader}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.miniTrackTitle, { color: p.text }]}>
            {track?.title || "Lyrics"}
          </Text>
          <Text numberOfLines={1} style={[styles.miniTrackArtist, { color: p.text2 }]}>
            {lyrics?.synced?.length ? "TIME-SYNCED LYRICS" : "LYRICS"}
          </Text>
        </View>

        {lyrics?.synced?.length ? (
          <View style={[styles.offsetBox, { borderColor: p.lineStrong }]}>
            <SpringPressable
              onPress={() => setLyricsOffsetS(Number((lyricsOffsetS - 0.5).toFixed(1)))}
              haptic
              style={styles.offsetBtn}
            >
              <Text style={[styles.offsetBtnText, { color: p.text }]}>-0.5s</Text>
            </SpringPressable>
            <Pressable onPress={() => setLyricsOffsetS(0)} style={styles.offsetVal}>
              <Text style={[styles.offsetValText, { color: p.text }]}>
                {lyricsOffsetS === 0 ? "0.0s" : `${lyricsOffsetS > 0 ? "+" : ""}${lyricsOffsetS.toFixed(1)}s`}
              </Text>
            </Pressable>
            <SpringPressable
              onPress={() => setLyricsOffsetS(Number((lyricsOffsetS + 0.5).toFixed(1)))}
              haptic
              style={styles.offsetBtn}
            >
              <Text style={[styles.offsetBtnText, { color: p.text }]}>+0.5s</Text>
            </SpringPressable>
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={lyricsRef}
        onScrollBeginDrag={() => {
          userScrollingUntilRef.current = Date.now() + 4500;
        }}
        contentContainerStyle={styles.lyricsScroll}
        showsVerticalScrollIndicator={false}
      >
        {lyricsLoading ? (
          <Text style={[styles.lyricsMuted, { color: p.text2 }]}>Loading lyrics…</Text>
        ) : lyrics?.instrumental ? (
          <Text style={[styles.lyricsHeadline, { color: p.text2 }]}>Instrumental</Text>
        ) : lyrics?.synced?.length ? (
          lyrics.synced.map((line, i) => {
            const prevLine = i > 0 ? lyrics.synced![i - 1] : null;
            const stanzaGap = Boolean(prevLine && line.timeS - prevLine.timeS >= 4.5);
            return (
              <WaveLyricLine
                key={`${line.timeS}-${i}`}
                index={i}
                text={line.text}
                timeS={line.timeS}
                activeIdx={activeLyricIdx}
                waveTick={wave.tick}
                waveDelta={wave.delta}
                stanzaGap={stanzaGap}
                fontSize={lyricFontSize}
                color={p.text}
                onLayoutY={onLayoutY}
                onPress={onPressLine}
              />
            );
          })
        ) : lyrics?.plain ? (
          <Text style={[styles.plainLyrics, { color: p.text2 }]}>{lyrics.plain}</Text>
        ) : (
          <Text style={[styles.lyricsMuted, { color: p.text2 }]}>No lyrics available for this song.</Text>
        )}
      </ScrollView>
    </View>
  );
});

/** Thin wrapper: renders NOTHING when closed -> zero playback-tick re-renders while browsing tabs! */
export function FullscreenPlayer() {
  const fullscreen = useAppStore((s) => s.fullscreen);
  if (!fullscreen) return null;
  return <FullscreenPlayerModal />;
}

function FullscreenPlayerModal() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const setFullscreen = useAppStore((s) => s.setFullscreen);
  const setFxSheetOpen = useAppStore((s) => s.setFxSheetOpen);
  const queue = useAppStore((s) => s.queue);
  const queueIndex = useAppStore((s) => s.queueIndex);
  const playing = useAppStore((s) => s.playing);
  const loading = useAppStore((s) => s.loading);
  const shuffle = useAppStore((s) => s.shuffle);
  const repeat = useAppStore((s) => s.repeat);
  const bestParts = useAppStore((s) => s.bestParts);
  const liked = useAppStore((s) => s.liked);
  const tasteLiked = useAppStore((s) => s.tasteLiked);
  const disliked = useAppStore((s) => s.disliked);
  const effects = useAppStore((s) => s.effects);
  const downloadedTracks = useAppStore((s) => s.downloadedTracks);
  const downloadingIds = useAppStore((s) => s.downloadingIds);

  const togglePlay = useAppStore((s) => s.togglePlay);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const prevTrack = useAppStore((s) => s.prevTrack);
  const jumpToQueue = useAppStore((s) => s.jumpToQueue);
  const removeFromQueue = useAppStore((s) => s.removeFromQueue);
  const clearUpcoming = useAppStore((s) => s.clearUpcoming);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const cycleRepeat = useAppStore((s) => s.cycleRepeat);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const toggleTasteLike = useAppStore((s) => s.toggleTasteLike);
  const toggleDislike = useAppStore((s) => s.toggleDislike);
  const downloadTrack = useAppStore((s) => s.downloadTrack);
  const removeDownload = useAppStore((s) => s.removeDownload);
  const setBestParts = useAppStore((s) => s.setBestParts);
  const openTrackMenu = useTrackActionSheet();

  const [tab, setTab] = useState<"player" | "lyrics" | "queue">("player");
  const coverScale = useRef(new Animated.Value(playing ? 1 : 0.93)).current;

  const track = queue[queueIndex];
  const isLiked = Boolean(track && liked.some((t) => t.id === track.id));
  const isTasteLiked = Boolean(track && tasteLiked.some((t) => t.id === track.id));
  const isDisliked = Boolean(track && disliked.some((t) => t.id === track.id));
  const isDownloaded = Boolean(track && downloadedTracks.some((d) => d.id === track.id));
  const isDownloading = Boolean(track && downloadingIds.includes(track.id));

  const fxActive =
    Math.abs(effects.rate - 1) > 0.01 ||
    effects.reverb > 0 ||
    effects.eqOn ||
    (!effects.linked && Math.abs(effects.semitones) > 0.05);

  const fxPillLabel = (() => {
    if (effects.reverb > 0 && Math.abs(effects.rate - 1) > 0.01) {
      return `${effects.rate.toFixed(2)}× · Rev`;
    }
    if (effects.reverb > 0) return `Reverb · ${effects.reverb}%`;
    if (Math.abs(effects.rate - 1) > 0.01) return `FX · ${effects.rate.toFixed(2)}×`;
    if (effects.eqOn) return "FX · EQ On";
    return "FX & EQ";
  })();

  useEffect(() => {
    Animated.spring(coverScale, {
      toValue: playing ? 1 : 0.93,
      speed: 20,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  }, [playing, coverScale]);

  const coverSize = Math.min(SCREEN_W - 56, 336);

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => setFullscreen(false)}
    >
      <View
        style={[
          styles.root,
          { backgroundColor: p.bg, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) },
        ]}
      >
        <PixelMosaicBackdrop variant="player" />

        {/* Top Bar with Liquid Glass Controls */}
        <View style={styles.topBar}>
          <SpringPressable onPress={() => setFullscreen(false)} hitSlop={10} haptic>
            <LiquidGlass interactive style={styles.circleGlass}>
              <ChevronDown size={21} color={p.text} />
            </LiquidGlass>
          </SpringPressable>

          <LiquidGlass style={styles.segGlass}>
            {(
              [
                ["player", "Now"],
                ["lyrics", "Lyrics"],
                ["queue", "Queue"],
              ] as const
            ).map(([k, label]) => {
              const on = tab === k;
              return (
                <SpringPressable
                  key={k}
                  onPress={() => setTab(k)}
                  haptic
                  scaleTo={0.95}
                  style={[styles.segBtn, on && { backgroundColor: p.accent }]}
                >
                  <Text style={[styles.segText, { color: on ? p.ink : p.text2 }]}>{label}</Text>
                </SpringPressable>
              );
            })}
          </LiquidGlass>

          <SpringPressable onPress={() => track && openTrackMenu(track)} hitSlop={10} haptic>
            <LiquidGlass interactive style={styles.circleGlass}>
              <MoreHorizontal size={19} color={p.text} />
            </LiquidGlass>
          </SpringPressable>
        </View>

        {/* Now Tab kept mounted (display toggle) -> ZERO black cover flash on Now <-> Lyrics switch */}
        <View style={[styles.playerBody, tab !== "player" && styles.hiddenTab]}>
          <Animated.View style={[styles.coverWrap, { transform: [{ scale: coverScale }] }]}>
            <Artwork
              uri={track?.artwork}
              size={coverSize}
              radius={18}
              iconSize={52}
              transition={0}
              style={{
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.14)",
                shadowColor: "#000",
                shadowOpacity: 0.6,
                shadowRadius: 28,
                shadowOffset: { width: 0, height: 14 },
              }}
            />
          </Animated.View>

          {/* Title + Artist + Like + Download */}
          <View style={styles.titleRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[styles.trackTitle, { color: p.text }]}>
                {track?.title || "Not Playing"}
              </Text>
              <Text numberOfLines={1} style={[styles.trackArtist, { color: p.text2 }]}>
                {track?.artist || "Select a track to begin"}
              </Text>
            </View>

            {track ? (
              <View style={[styles.inlineBtns, { gap: 6 }]}>
                <SpringPressable
                  onPress={() => toggleTasteLike(track)}
                  haptic
                  scaleTo={0.86}
                  style={[
                    styles.squareIconBtn,
                    {
                      width: 36,
                      height: 36,
                      borderColor: isTasteLiked ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.12)",
                      backgroundColor: isTasteLiked ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.06)",
                    },
                  ]}
                >
                  <ThumbsUp size={16} color={isTasteLiked ? p.text : p.text2} fill={isTasteLiked ? p.text : "none"} />
                </SpringPressable>
                <SpringPressable
                  onPress={() => toggleDislike(track)}
                  haptic
                  scaleTo={0.86}
                  style={[
                    styles.squareIconBtn,
                    {
                      width: 36,
                      height: 36,
                      borderColor: isDisliked ? "rgba(229,72,77,0.45)" : "rgba(255,255,255,0.12)",
                      backgroundColor: isDisliked ? "rgba(229,72,77,0.14)" : "rgba(255,255,255,0.06)",
                    },
                  ]}
                >
                  <ThumbsDown size={16} color={isDisliked ? "#E5484D" : p.text2} fill={isDisliked ? "#E5484D" : "none"} />
                </SpringPressable>
                <SpringPressable
                  onPress={() => toggleLike(track)}
                  haptic
                  scaleTo={0.86}
                  style={[styles.squareIconBtn, { width: 36, height: 36, borderColor: "rgba(255,255,255,0.12)" }]}
                >
                  <Heart size={17} color={isLiked ? p.text : p.text2} fill={isLiked ? p.text : "none"} />
                </SpringPressable>
                <SpringPressable
                  disabled={isDownloading}
                  haptic
                  scaleTo={0.86}
                  onPress={() => void (isDownloaded ? removeDownload(track.id) : downloadTrack(track))}
                  style={[styles.squareIconBtn, { width: 36, height: 36, borderColor: "rgba(255,255,255,0.12)" }]}
                >
                  {isDownloading ? (
                    <ActivityIndicator size="small" color={p.text} />
                  ) : isDownloaded ? (
                    <CheckCircle2 size={17} color={p.text} />
                  ) : (
                    <Download size={17} color={p.text2} />
                  )}
                </SpringPressable>
              </View>
            ) : null}
          </View>

          {/* Isolated 52-bar Waveform Scrubber */}
          <WaveformScrubber track={track} />

          {/* Transport */}
          <View style={styles.transport}>
            <SpringPressable
              onPress={() => setShuffle(!shuffle)}
              scaleTo={0.86}
              style={[styles.trIcon, shuffle && styles.trIconOn]}
            >
              <Shuffle size={19} color={shuffle ? p.text : p.text2} />
            </SpringPressable>
            <SpringPressable onPress={() => void prevTrack()} scaleTo={0.86} style={styles.trIcon}>
              <SkipBack size={26} color={p.text} fill={p.text} />
            </SpringPressable>
            <SpringPressable
              onPress={togglePlay}
              scaleTo={0.9}
              style={[styles.playSquare, { backgroundColor: p.accent }]}
            >
              {loading ? (
                <ActivityIndicator size="small" color={p.ink} />
              ) : playing ? (
                <Pause size={25} color={p.ink} fill={p.ink} />
              ) : (
                <Play size={25} color={p.ink} fill={p.ink} style={{ marginLeft: 2 }} />
              )}
            </SpringPressable>
            <SpringPressable onPress={() => void nextTrack()} scaleTo={0.86} style={styles.trIcon}>
              <SkipForward size={26} color={p.text} fill={p.text} />
            </SpringPressable>
            <SpringPressable
              onPress={cycleRepeat}
              scaleTo={0.86}
              style={[styles.trIcon, repeat !== "off" && styles.trIconOn]}
            >
              {repeat === "one" ? (
                <Repeat1 size={19} color={p.text} />
              ) : (
                <Repeat size={19} color={repeat !== "off" ? p.text : p.text2} />
              )}
            </SpringPressable>
          </View>

          {/* Clean Bottom Liquid Glass Utility Pills */}
          <View style={styles.utilityRow}>
            <SpringPressable onPress={() => setBestParts(!bestParts)} haptic scaleTo={0.96} style={{ flex: 1 }}>
              <LiquidGlass
                interactive
                tintColor={bestParts ? "rgba(245,245,247,0.88)" : "rgba(255,255,255,0.08)"}
                style={[styles.utilPill, bestParts && { backgroundColor: p.accent }]}
              >
                <Activity size={15} color={bestParts ? p.ink : p.text} />
                <Text numberOfLines={1} style={[styles.utilText, { color: bestParts ? p.ink : p.text }]}>
                  Best Parts
                </Text>
              </LiquidGlass>
            </SpringPressable>

            <SpringPressable onPress={() => setFxSheetOpen(true)} haptic scaleTo={0.96} style={{ flex: 1 }}>
              <LiquidGlass
                interactive
                tintColor={fxActive ? "rgba(245,245,247,0.88)" : "rgba(255,255,255,0.08)"}
                style={[styles.utilPill, fxActive && { backgroundColor: p.accent }]}
              >
                <SlidersHorizontal size={15} color={fxActive ? p.ink : p.text} />
                <Text numberOfLines={1} style={[styles.utilText, { color: fxActive ? p.ink : p.text }]}>
                  {fxPillLabel}
                </Text>
              </LiquidGlass>
            </SpringPressable>
          </View>
        </View>

        {tab === "lyrics" ? <LyricsTabView track={track} /> : null}

        {tab === "queue" ? (
          <View style={styles.tabBody}>
            <View style={styles.lyricsHeader}>
              <Text style={[styles.eyebrow, { color: p.text2 }]}>PLAYING QUEUE · {queue.length} SONGS</Text>
              {queue.length - queueIndex > 1 ? (
                <SpringPressable onPress={clearUpcoming} hitSlop={8} haptic>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.text }}>Clear upcoming</Text>
                </SpringPressable>
              ) : null}
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 40, gap: 4 }} showsVerticalScrollIndicator={false}>
              {queue.map((t, i) => {
                const isCur = i === queueIndex;
                return (
                  <SpringPressable
                    key={`${t.id}-${i}`}
                    onPress={() => void jumpToQueue(i)}
                    scaleTo={0.98}
                    style={[styles.qRow, isCur && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                  >
                    <Text style={[styles.qIdx, { color: isCur ? p.text : p.text2 }]}>{i + 1}</Text>
                    <Artwork uri={t.artwork} size={42} radius={7} iconSize={15} transition={0} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={[styles.qTitle, { color: p.text }]}>
                        {t.title}
                      </Text>
                      <Text numberOfLines={1} style={[styles.qArtist, { color: p.text2 }]}>
                        {t.artist}
                      </Text>
                    </View>
                    {!isCur ? (
                      <SpringPressable
                        onPress={(e) => {
                          e.stopPropagation();
                          removeFromQueue(i);
                        }}
                        hitSlop={8}
                        style={{ padding: 6 }}
                      >
                        <Trash2 size={15} color={p.text2} />
                      </SpringPressable>
                    ) : (
                      <Text style={{ fontSize: 11, fontWeight: "800", color: p.text }}>NOW</Text>
                    )}
                  </SpringPressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Inline FX & Action Sheets glide over FullscreenPlayer with zero nested Modal conflict */}
        <FxSheet inline />
        <ActionSheetModal inline />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hiddenTab: { display: "none" },
  topBar: {
    height: 58,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  circleGlass: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  segGlass: {
    flexDirection: "row",
    padding: 3.5,
    borderRadius: 999,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
  },
  segText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  playerBody: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "space-evenly",
  },
  coverWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  trackTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  trackArtist: {
    fontSize: 15,
    marginTop: 2,
  },
  inlineBtns: {
    flexDirection: "row",
    gap: 8,
  },
  squareIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  waveSection: {
    gap: 6,
  },
  waveBars: {
    height: 40,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2.5,
  },
  waveBar: {
    flex: 1,
    borderRadius: 1.5,
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  timeText: {
    fontSize: 11.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  transport: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
  },
  trIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  trIconOn: {
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  playSquare: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  utilityRow: {
    flexDirection: "row",
    gap: 12,
  },
  utilPill: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  utilText: {
    fontSize: 13.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  tabBody: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  lyricsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
  },
  miniTrackTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  miniTrackArtist: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
    marginTop: 2,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  offsetBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: 9,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  offsetBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  offsetBtnText: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  offsetVal: {
    paddingHorizontal: 6,
  },
  offsetValText: {
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  lyricsScroll: {
    paddingTop: 24,
    paddingBottom: 120,
  },
  lyricsMuted: {
    fontSize: 16,
    marginTop: 40,
  },
  lyricsHeadline: {
    fontSize: 22,
    fontWeight: "700",
    marginTop: 40,
  },
  plainLyrics: {
    fontSize: 17,
    lineHeight: 30,
  },
  qRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
  },
  qIdx: {
    width: 22,
    fontSize: 11.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  qTitle: {
    fontSize: 13.5,
    fontWeight: "600",
  },
  qArtist: {
    fontSize: 12,
    marginTop: 1,
  },
});
