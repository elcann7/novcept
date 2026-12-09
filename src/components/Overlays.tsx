import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Check, ImagePlus, LogOut, Mail, Minus, Plus, RefreshCw, Waves, X } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { audioEngine } from "../services/audioEngine";
import { Artwork, NovceptLogo, SpringPressable, usePalette } from "./NovceptKit";
import type { ReverbPreset } from "../types/music";
import {
  backendEnabled,
  sendEmailOtp,
  signInWithDiscord,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  validEmail,
  verifyEmailOtp,
} from "../services/supabase";

const SPEED_PRESETS = [0.8, 0.9, 1.0, 1.15, 1.25, 1.35];

const REVERB_SPACES: { id: ReverbPreset; label: string }[] = [
  { id: "hall", label: "Hall" },
  { id: "cathedral", label: "Cathedral" },
  { id: "room", label: "Room" },
  { id: "plate", label: "Plate" },
  { id: "small", label: "Small" },
];

const EQ_LABELS = ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];

const EQ_PRESETS: Record<string, Record<string, number[]>> = {
  Enhance: {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Studio: [2, 1, 0, 0, 0, 1, 2, 2, 1, 1],
    Warm: [3, 3, 2, 1, 0, -1, -1, 0, 1, 1],
    Crystal: [0, 0, 0, 0, 1, 2, 3, 4, 4, 3],
    "Late Night": [3, 2, 1, 0, -1, -1, 0, 1, 2, 1],
    Cinema: [4, 3, 1, 0, -1, 0, 1, 2, 3, 4],
  },
  Genres: {
    Pop: [-1, 1, 3, 3, 1, 0, 1, 2, 2, 1],
    Rock: [4, 3, 1, -1, -1, 1, 3, 4, 4, 3],
    "Hip-Hop": [5, 5, 3, 1, -1, 0, 1, 2, 2, 3],
    Electronic: [4, 4, 2, 0, -2, 1, 2, 4, 4, 5],
    Indie: [1, 2, 1, 0, 1, 2, 2, 1, 1, 0],
    Acoustic: [2, 1, 1, 1, 2, 2, 2, 2, 1, 1],
  },
  Accents: {
    Bass: [5, 4, 3, 1, 0, 0, 0, 0, 0, 0],
    "Deep Bass": [7, 6, 4, 1, -1, 0, 0, 1, 1, 1],
    "Less Bass": [-5, -4, -2, 0, 0, 1, 1, 1, 1, 0],
    Vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
    Treble: [0, 0, 0, 0, 0, 1, 3, 4, 5, 5],
    Loudness: [5, 4, 2, 0, -1, 0, 0, 2, 4, 5],
  },
};

function sameEqCurve(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 0.15);
}

/**
 * Smooth iOS spring bottom sheet (backdrop fade + spring slide-up).
 * Supports `inline` mode so sheets opened inside FullscreenPlayer NEVER conflict with iOS nested Modals.
 */
function SpringSheet({
  visible,
  onClose,
  inline = false,
  avoidKeyboard = true,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  inline?: boolean;
  avoidKeyboard?: boolean;
  children: React.ReactNode;
}) {
  const p = usePalette();
  const [mounted, setMounted] = useState(visible);
  const wasVisible = useRef(false);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(520)).current;

  useEffect(() => {
    let rafId: number | null = null;
    if (visible && !wasVisible.current) {
      wasVisible.current = true;
      setMounted(true);
      backdropOpacity.setValue(0);
      sheetY.setValue(460);
      // Let child views finish mounting on frame 0 so the native-driver spring glides at locked 120 FPS
      rafId = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(backdropOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
          Animated.spring(sheetY, {
            toValue: 0,
            stiffness: 360,
            damping: 32,
            mass: 0.82,
            useNativeDriver: true,
          }),
        ]).start();
      });
    } else if (!visible && wasVisible.current) {
      wasVisible.current = false;
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(sheetY, { toValue: 460, duration: 155, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished && !wasVisible.current) setMounted(false);
      });
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [visible, backdropOpacity, sheetY]);

  if (!mounted) return null;

  const inner = (
    <>
      <Animated.View style={[styles.backdropDim, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS={false}
        style={[
          styles.sheet,
          {
            backgroundColor: "rgba(22, 22, 27, 0.98)",
            borderColor: p.lineStrong,
            transform: [{ translateY: sheetY }],
          },
        ]}
      >
        <View style={styles.handleBar} />
        {children}
      </Animated.View>
    </>
  );

  const content = avoidKeyboard ? (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.backdropWrap, inline && StyleSheet.absoluteFill, inline && { zIndex: 90 }]}
    >
      {inner}
    </KeyboardAvoidingView>
  ) : (
    <View style={[styles.backdropWrap, inline && StyleSheet.absoluteFill, inline && { zIndex: 90 }]}>
      {inner}
    </View>
  );

  if (inline) return content;

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

/** Thin wrapper: zero heavy FX/EQ store subscriptions while sheet is closed */
export function FxSheet({ inline = false }: { inline?: boolean }) {
  const open = useAppStore((s) => s.fxSheetOpen);
  const fullscreen = useAppStore((s) => s.fullscreen);
  const setOpen = useAppStore((s) => s.setFxSheetOpen);
  const shouldShow = inline ? open && fullscreen : open && !fullscreen;

  return (
    <SpringSheet visible={shouldShow} onClose={() => setOpen(false)} inline={inline} avoidKeyboard={false}>
      <FxSheetBody />
    </SpringSheet>
  );
}

const FxSheetBody = React.memo(function FxSheetBody() {
  const p = usePalette();
  const effects = useAppStore((s) => s.effects);
  const setEffects = useAppStore((s) => s.setEffects);
  const resetEffects = useAppStore((s) => s.resetEffects);
  const customEq = useAppStore((s) => s.customEq);
  const saveCustomEq = useAppStore((s) => s.saveCustomEq);
  const nativeDspAvailable = useAppStore((s) => s.nativeDspAvailable);
  const bestParts = useAppStore((s) => s.bestParts);
  const setBestParts = useAppStore((s) => s.setBestParts);

  const [section, setSection] = useState<"fx" | "eq">("fx");
  const [eqCat, setEqCat] = useState<"Enhance" | "Genres" | "Accents">("Enhance");
  const [sliderW, setSliderW] = useState(260);
  const [dragging, setDragging] = useState(false);
  const [liveMix, setLiveMix] = useState<number | null>(null);
  const [liveRoom, setLiveRoom] = useState<number | null>(null);
  const [liveDecay, setLiveDecay] = useState<number | null>(null);
  const [liveEq, setLiveEq] = useState<number[] | null>(null);
  const liveMixRef = useRef<number | null>(null);
  const liveRoomRef = useRef<number | null>(null);
  const liveDecayRef = useRef<number | null>(null);
  const liveEqRef = useRef<number[] | null>(null);

  const shownReverb = liveMix ?? effects.reverb;
  const shownRoom = liveRoom ?? (effects.reverbRoom ?? 3.2);
  const shownDecay = liveDecay ?? (effects.reverbDecay ?? 2.4);
  const shownEq = liveEq ?? effects.eq;

  const stepRate = (delta: number) => {
    const next = Math.max(0.5, Math.min(1.5, Number((effects.rate + delta).toFixed(2))));
    setEffects({ rate: next });
  };

  const stepSemitones = (delta: number) => {
    const next = Math.max(-6, Math.min(6, Number((effects.semitones + delta).toFixed(1))));
    setEffects({ linked: false, semitones: next });
  };

  const previewMixFromX = (x: number) => {
    if (sliderW <= 0) return;
    const pct = Math.max(1, Math.min(100, Math.round((x / sliderW) * 100)));
    if (liveMixRef.current === pct) return;
    liveMixRef.current = pct;
    setLiveMix(pct);
    audioEngine.setReverb(pct, shownRoom, shownDecay);
  };
  const finishMixDrag = () => {
    setDragging(false);
    const v = liveMixRef.current;
    liveMixRef.current = null;
    setLiveMix(null);
    if (v !== null) setEffects({ reverb: v });
  };

  const previewRoomFromX = (x: number) => {
    if (sliderW <= 0) return;
    const val = Math.max(0.6, Math.min(6.0, Number((0.6 + (x / sliderW) * 5.4).toFixed(1))));
    if (liveRoomRef.current === val) return;
    liveRoomRef.current = val;
    setLiveRoom(val);
    audioEngine.setReverb(shownReverb, val, shownDecay);
  };
  const finishRoomDrag = () => {
    setDragging(false);
    const v = liveRoomRef.current;
    liveRoomRef.current = null;
    setLiveRoom(null);
    if (v !== null) setEffects({ reverbRoom: v });
  };

  const previewDecayFromX = (x: number) => {
    if (sliderW <= 0) return;
    const val = Math.max(0.8, Math.min(5.0, Number((0.8 + (x / sliderW) * 4.2).toFixed(1))));
    if (liveDecayRef.current === val) return;
    liveDecayRef.current = val;
    setLiveDecay(val);
    audioEngine.setReverb(shownReverb, shownRoom, val);
  };
  const finishDecayDrag = () => {
    setDragging(false);
    const v = liveDecayRef.current;
    liveDecayRef.current = null;
    setLiveDecay(null);
    if (v !== null) setEffects({ reverbDecay: v });
  };

  const isSlowedReverb = Math.abs(effects.rate - 0.85) < 0.02 && effects.linked && shownReverb >= 25;
  const toggleSlowedReverb = () => {
    if (isSlowedReverb) {
      setEffects({ rate: 1, linked: true, semitones: 0, reverb: 0 });
    } else {
      setEffects({ rate: 0.85, linked: true, semitones: 0, reverb: 45, reverbRoom: 3.4, reverbDecay: 2.2 });
    }
  };

  const displayedSt = effects.linked
    ? Number((12 * Math.log2(effects.rate)).toFixed(1))
    : effects.semitones;

  const previewBandFromY = (bandIdx: number, locationY: number, trackH: number) => {
    if (trackH <= 0) return;
    const ratio = Math.max(0, Math.min(1, 1 - locationY / trackH));
    const db = Math.round(ratio * 24 - 12);
    const base = liveEqRef.current ?? effects.eq;
    if (base[bandIdx] === db) return;
    const nextEq = [...base];
    nextEq[bandIdx] = Math.max(-12, Math.min(12, db));
    liveEqRef.current = nextEq;
    setLiveEq(nextEq);
    audioEngine.setEqualizer(true, nextEq);
  };

  const finishBandDrag = () => {
    setDragging(false);
    const finalEq = liveEqRef.current;
    liveEqRef.current = null;
    setLiveEq(null);
    if (finalEq) setEffects({ eqOn: true, eq: finalEq });
  };

  return (
    <>
      <View style={styles.sheetHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sheetTitle, { color: p.text }]}>
            {section === "fx" ? "Playback FX" : "10-Band Equalizer"}
          </Text>
          <Text style={[styles.sheetSub, { color: p.text3 }]}>
            {section === "fx" ? "Speed, pitch, reverb & chorus mode" : "Precision studio frequency shaping"}
          </Text>
        </View>
        <SpringPressable onPress={resetEffects} haptic style={styles.smallGhostBtn}>
          <Text style={[styles.smallGhostText, { color: p.text2 }]}>Reset</Text>
        </SpringPressable>
      </View>

      {/* Top Mode Switch: FX & Reverb | 10-Band EQ */}
      <View style={[styles.presetRow, { borderColor: p.line, marginBottom: 14 }]}>
        <SpringPressable
          onPress={() => setSection("fx")}
          haptic
          scaleTo={0.96}
          style={[styles.presetBtn, section === "fx" && { backgroundColor: p.accent }]}
        >
          <Text numberOfLines={1} style={[styles.presetText, { color: section === "fx" ? p.ink : p.text2 }]}>
            FX &amp; Reverb{shownReverb > 0 ? ` · ${shownReverb}%` : ""}
          </Text>
        </SpringPressable>
        <SpringPressable
          onPress={() => setSection("eq")}
          haptic
          scaleTo={0.96}
          style={[styles.presetBtn, section === "eq" && { backgroundColor: p.accent }]}
        >
          <Text numberOfLines={1} style={[styles.presetText, { color: section === "eq" ? p.ink : p.text2 }]}>
            10-Band EQ{effects.eqOn ? " · ON" : ""}
          </Text>
        </SpringPressable>
      </View>

      <ScrollView
        scrollEnabled={!dragging}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 8 }}
      >
        {section === "fx" ? (
          <>
            {/* Quick Slowed + Reverb one-tap toggle */}
            <SpringPressable
              onPress={toggleSlowedReverb}
              haptic
              scaleTo={0.975}
              style={[
                styles.quickModeCard,
                {
                  borderColor: isSlowedReverb ? p.accent : p.line,
                  backgroundColor: isSlowedReverb ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)",
                },
              ]}
            >
              <View style={styles.quickModeIcon}>
                <Waves size={17} color={p.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Slowed + Reverb</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>0.85× vinyl varispeed · Hall reverb 38%</Text>
              </View>
              <View
                style={[
                  styles.quickBadge,
                  { backgroundColor: isSlowedReverb ? p.accent : "rgba(255,255,255,0.1)" },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: isSlowedReverb ? p.ink : p.text2 }}>
                  {isSlowedReverb ? "Active" : "Apply"}
                </Text>
              </View>
            </SpringPressable>

            {/* 6 Speed Presets */}
            <Text style={[styles.fxLabel, { color: p.text3 }]}>PLAYBACK SPEED</Text>
            <View style={[styles.presetRow, { borderColor: p.line }]}>
              {SPEED_PRESETS.map((rate) => {
                const on = Math.abs(effects.rate - rate) < 0.015;
                return (
                  <SpringPressable
                    key={rate}
                    onPress={() => setEffects({ rate })}
                    haptic
                    scaleTo={0.93}
                    style={[styles.presetBtn, on && { backgroundColor: p.accent }]}
                  >
                    <Text numberOfLines={1} style={[styles.presetText, { color: on ? p.ink : p.text2 }]}>
                      {rate === 1 ? "1.0×" : `${rate}×`}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>

            <View style={[styles.settingRow, { borderColor: p.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Fine Speed</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>0.50× to 1.50×</Text>
              </View>
              <View style={styles.stepper}>
                <SpringPressable onPress={() => stepRate(-0.05)} haptic scaleTo={0.88} style={styles.stepBtn}>
                  <Minus size={14} color={p.text} />
                </SpringPressable>
                <Text numberOfLines={1} style={[styles.stepVal, { color: p.text }]}>
                  {effects.rate.toFixed(2)}×
                </Text>
                <SpringPressable onPress={() => stepRate(0.05)} haptic scaleTo={0.88} style={styles.stepBtn}>
                  <Plus size={14} color={p.text} />
                </SpringPressable>
              </View>
            </View>

            <View style={[styles.settingRow, { borderColor: p.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Link speed to pitch</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>Natural vinyl / slowed varispeed</Text>
              </View>
              <Switch
                value={effects.linked}
                onValueChange={(v) => setEffects({ linked: v })}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
                thumbColor={effects.linked ? p.ink : "#fff"}
              />
            </View>

            <View style={[styles.settingRow, { borderColor: p.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Pitch Shift</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>
                  {effects.linked ? "Following speed automatically" : "Independent semitone shift"}
                </Text>
              </View>
              <View style={styles.stepper}>
                <SpringPressable onPress={() => stepSemitones(-0.5)} haptic scaleTo={0.88} style={styles.stepBtn}>
                  <Minus size={14} color={p.text} />
                </SpringPressable>
                <Text numberOfLines={1} style={[styles.stepVal, { color: p.text }]}>
                  {displayedSt > 0 ? `+${displayedSt.toFixed(1)}` : displayedSt.toFixed(1)} st
                </Text>
                <SpringPressable onPress={() => stepSemitones(0.5)} haptic scaleTo={0.88} style={styles.stepBtn}>
                  <Plus size={14} color={p.text} />
                </SpringPressable>
              </View>
            </View>

            {/* Hall Reverb — exact parity with Novcept-PC (Toggle + Mix / Room Size / Decay) */}
            <View style={[styles.reverbBlock, { borderColor: p.line }]}>
              <View style={styles.reverbTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: p.text }]}>Hall Reverb</Text>
                  <Text style={[styles.rowDesc, { color: p.text3 }]}>
                    {shownReverb > 0 ? `${shownReverb}% · ${shownRoom.toFixed(1)}s · decay ${shownDecay.toFixed(1)}` : "Real-time acoustic space"}
                  </Text>
                </View>
                <Switch
                  value={shownReverb > 0}
                  onValueChange={(on) => setEffects({ reverb: on ? 45 : 0 })}
                  trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
                  thumbColor={shownReverb > 0 ? p.ink : "#fff"}
                />
              </View>

              {shownReverb > 0 ? (
                <View style={{ gap: 10, paddingTop: 10 }}>
                  {/* Mix */}
                  <View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Mix</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: p.text, fontVariant: ["tabular-nums"] }}>
                        {Math.round(shownReverb)}%
                      </Text>
                    </View>
                    <View
                      onLayout={(e) => setSliderW(e.nativeEvent.layout.width)}
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderTerminationRequest={() => false}
                      onResponderGrant={(e) => {
                        setDragging(true);
                        previewMixFromX(e.nativeEvent.locationX);
                      }}
                      onResponderMove={(e) => previewMixFromX(e.nativeEvent.locationX)}
                      onResponderRelease={finishMixDrag}
                      onResponderTerminate={finishMixDrag}
                      style={styles.sliderTouch}
                    >
                      <View pointerEvents="none" style={styles.sliderTrack}>
                        <View style={[styles.sliderFill, { width: `${Math.round(shownReverb)}%`, backgroundColor: p.accent }]} />
                      </View>
                      <View pointerEvents="none" style={[styles.sliderThumb, { left: `${Math.round(shownReverb)}%`, backgroundColor: p.accent }]} />
                    </View>
                  </View>

                  {/* Room Size */}
                  <View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Room Size</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: p.text, fontVariant: ["tabular-nums"] }}>
                        {shownRoom.toFixed(1)}s
                      </Text>
                    </View>
                    <View
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderTerminationRequest={() => false}
                      onResponderGrant={(e) => {
                        setDragging(true);
                        previewRoomFromX(e.nativeEvent.locationX);
                      }}
                      onResponderMove={(e) => previewRoomFromX(e.nativeEvent.locationX)}
                      onResponderRelease={finishRoomDrag}
                      onResponderTerminate={finishRoomDrag}
                      style={styles.sliderTouch}
                    >
                      <View pointerEvents="none" style={styles.sliderTrack}>
                        <View
                          style={[
                            styles.sliderFill,
                            { width: `${Math.round(((shownRoom - 0.6) / 5.4) * 100)}%`, backgroundColor: p.accent },
                          ]}
                        />
                      </View>
                      <View
                        pointerEvents="none"
                        style={[
                          styles.sliderThumb,
                          { left: `${Math.round(((shownRoom - 0.6) / 5.4) * 100)}%`, backgroundColor: p.accent },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Decay */}
                  <View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: p.text2 }}>Decay</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: p.text, fontVariant: ["tabular-nums"] }}>
                        {shownDecay.toFixed(1)}
                      </Text>
                    </View>
                    <View
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderTerminationRequest={() => false}
                      onResponderGrant={(e) => {
                        setDragging(true);
                        previewDecayFromX(e.nativeEvent.locationX);
                      }}
                      onResponderMove={(e) => previewDecayFromX(e.nativeEvent.locationX)}
                      onResponderRelease={finishDecayDrag}
                      onResponderTerminate={finishDecayDrag}
                      style={styles.sliderTouch}
                    >
                      <View pointerEvents="none" style={styles.sliderTrack}>
                        <View
                          style={[
                            styles.sliderFill,
                            { width: `${Math.round(((shownDecay - 0.8) / 4.2) * 100)}%`, backgroundColor: p.accent },
                          ]}
                        />
                      </View>
                      <View
                        pointerEvents="none"
                        style={[
                          styles.sliderThumb,
                          { left: `${Math.round(((shownDecay - 0.8) / 4.2) * 100)}%`, backgroundColor: p.accent },
                        ]}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </View>

            <View style={[styles.settingRow, { borderColor: p.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Keep FX across tracks</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>Hold speed &amp; reverb on track change</Text>
              </View>
              <Switch
                value={effects.keepAcrossTracks}
                onValueChange={(v) => setEffects({ keepAcrossTracks: v })}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
                thumbColor={effects.keepAcrossTracks ? p.ink : "#fff"}
              />
            </View>

            <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Best Parts chorus mode</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>Jump straight to the song&apos;s hook</Text>
              </View>
              <Switch
                value={bestParts}
                onValueChange={setBestParts}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
                thumbColor={bestParts ? p.ink : "#fff"}
              />
            </View>
          </>
        ) : (
          <>
            {/* 10-Band EQ Enable Toggle */}
            <View style={[styles.settingRow, { borderColor: p.line, paddingTop: 2 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>Equalizer</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>
                  {effects.eqOn ? "Active across 10 studio bands" : "Bypassed (flat response)"}
                </Text>
              </View>
              <Switch
                value={effects.eqOn}
                onValueChange={(v) => setEffects({ eqOn: v })}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
                thumbColor={effects.eqOn ? p.ink : "#fff"}
              />
            </View>

            {/* EQ Preset Categories */}
            <View style={[styles.presetRow, { borderColor: p.line, marginTop: 12, marginBottom: 10 }]}>
              {(["Enhance", "Genres", "Accents"] as const).map((cat) => {
                const on = eqCat === cat;
                return (
                  <SpringPressable
                    key={cat}
                    onPress={() => setEqCat(cat)}
                    haptic
                    scaleTo={0.95}
                    style={[styles.presetBtn, on && { backgroundColor: "rgba(255,255,255,0.16)" }]}
                  >
                    <Text numberOfLines={1} style={[styles.presetText, { color: on ? p.text : p.text3 }]}>
                      {cat}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>

            {/* Preset Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, paddingBottom: 14 }}
            >
              {Object.entries(EQ_PRESETS[eqCat]!).map(([name, curve]) => {
                const on = effects.eqOn && sameEqCurve(effects.eq, curve);
                return (
                  <SpringPressable
                    key={name}
                    onPress={() => setEffects({ eqOn: name !== "Flat", eq: [...curve] })}
                    haptic
                    scaleTo={0.94}
                    style={[
                      styles.eqChip,
                      {
                        backgroundColor: on ? p.accent : "rgba(255,255,255,0.08)",
                        borderColor: on ? p.accent : p.line,
                      },
                    ]}
                  >
                    <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: "700", color: on ? p.ink : p.text2 }}>
                      {name}
                    </Text>
                  </SpringPressable>
                );
              })}
              <SpringPressable
                onPress={() => setEffects({ eqOn: true, eq: [...customEq] })}
                haptic
                scaleTo={0.94}
                style={[
                  styles.eqChip,
                  {
                    backgroundColor:
                      effects.eqOn && sameEqCurve(effects.eq, customEq) ? p.accent : "rgba(255,255,255,0.08)",
                    borderColor: p.line,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12.5,
                    fontWeight: "700",
                    color: effects.eqOn && sameEqCurve(effects.eq, customEq) ? p.ink : p.text2,
                  }}
                >
                  My EQ
                </Text>
              </SpringPressable>
            </ScrollView>

            {/* Interactive 10-Band Vertical Faders — scroll-locked during drag, zero coordinate jump */}
            <View style={[styles.eqBoard, { borderColor: p.line }]}>
              {EQ_LABELS.map((lbl, idx) => {
                const val = shownEq[idx] ?? 0;
                const pct = ((val + 12) / 24) * 100;
                const faderH = 128;
                return (
                  <View key={lbl} style={styles.eqCol}>
                    <Text numberOfLines={1} style={[styles.eqDb, { color: val !== 0 && (effects.eqOn || liveEq) ? p.text : p.text3 }]}>
                      {val > 0 ? `+${Math.round(val)}` : Math.round(val)}
                    </Text>
                    <View
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderTerminationRequest={() => false}
                      onResponderGrant={(e) => {
                        setDragging(true);
                        previewBandFromY(idx, e.nativeEvent.locationY, faderH);
                      }}
                      onResponderMove={(e) => previewBandFromY(idx, e.nativeEvent.locationY, faderH)}
                      onResponderRelease={finishBandDrag}
                      onResponderTerminate={finishBandDrag}
                      style={[styles.eqTrackTouch, { height: faderH }]}
                    >
                      <View pointerEvents="none" style={styles.eqTrackRail}>
                        <View style={styles.eqZeroMark} />
                        <View
                          style={[
                            styles.eqTrackFill,
                            {
                              height: `${Math.max(4, pct)}%`,
                              backgroundColor: effects.eqOn || liveEq ? p.accent : "rgba(255,255,255,0.3)",
                            },
                          ]}
                        />
                      </View>
                    </View>
                    <Text numberOfLines={1} style={[styles.eqFreq, { color: p.text3 }]}>
                      {lbl}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <SpringPressable
                onPress={() => saveCustomEq(effects.eq)}
                haptic
                scaleTo={0.96}
                style={[styles.ghostBtn, { flex: 1, borderColor: p.line, height: 38 }]}
              >
                <Text style={[styles.ghostBtnText, { color: p.text, fontSize: 13 }]}>Save as My EQ</Text>
              </SpringPressable>
              <SpringPressable
                onPress={() => setEffects({ eqOn: false, eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })}
                haptic
                scaleTo={0.96}
                style={[styles.ghostBtn, { flex: 1, borderColor: p.line, height: 38 }]}
              >
                <Text style={[styles.ghostBtnText, { color: p.text2, fontSize: 13 }]}>Flatten</Text>
              </SpringPressable>
            </View>
          </>
        )}

        {!nativeDspAvailable ? (
          <Text style={[styles.dspNote, { color: p.text3 }]}>
            Previewing in Expo Go · Real-time Hall Reverb &amp; 10-Band EQ activate natively in the iOS IPA build.
          </Text>
        ) : null}
      </ScrollView>
    </>
  );
});

/** Your Wave Settings Modal */
export function WaveSettingsModal() {
  const p = usePalette();
  const open = useAppStore((s) => s.waveModalOpen);
  const setOpen = useAppStore((s) => s.setWaveModalOpen);
  const discovery = useAppStore((s) => s.waveDiscovery);
  const setDiscovery = useAppStore((s) => s.setWaveDiscovery);
  const bestParts = useAppStore((s) => s.bestParts);
  const setBestParts = useAppStore((s) => s.setBestParts);
  const startWave = useAppStore((s) => s.startWave);

  const modes: { id: "familiar" | "balanced" | "fresh"; title: string; desc: string }[] = [
    { id: "familiar", title: "Familiar", desc: "Mostly favorites & artists you play often" },
    { id: "balanced", title: "Balanced", desc: "A blend of known songs and similar artists" },
    { id: "fresh", title: "Fresh", desc: "New tracks & unexplored artists first" },
  ];

  return (
    <SpringSheet visible={open} onClose={() => setOpen(false)}>
      <View style={styles.sheetHeader}>
        <View>
          <Text style={[styles.sheetTitle, { color: p.text }]}>Your Wave Settings</Text>
          <Text style={[styles.sheetSub, { color: p.text3 }]}>Tune how adventurous your station is</Text>
        </View>
        <SpringPressable onPress={() => setOpen(false)} hitSlop={8}>
          <X size={18} color={p.text2} />
        </SpringPressable>
      </View>

      <View style={{ gap: 8, marginBottom: 14 }}>
        {modes.map((m) => {
          const on = discovery === m.id;
          return (
            <SpringPressable
              key={m.id}
              onPress={() => setDiscovery(m.id)}
              haptic
              scaleTo={0.98}
              style={[
                styles.modeCard,
                {
                  borderColor: on ? p.accent : p.line,
                  backgroundColor: on ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.03)",
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: p.text }]}>{m.title}</Text>
                <Text style={[styles.rowDesc, { color: p.text3 }]}>{m.desc}</Text>
              </View>
              {on ? <Check size={16} color={p.accent} /> : null}
            </SpringPressable>
          );
        })}
      </View>

      <View style={[styles.settingRow, { borderColor: p.line }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: p.text }]}>Best Parts mode</Text>
          <Text style={[styles.rowDesc, { color: p.text3 }]}>Start each song at its peak chorus</Text>
        </View>
        <Switch
          value={bestParts}
          onValueChange={setBestParts}
          trackColor={{ false: "rgba(255,255,255,0.16)", true: p.accent }}
          thumbColor={bestParts ? p.ink : "#fff"}
        />
      </View>

      <SpringPressable
        haptic
        onPress={() => {
          setOpen(false);
          void startWave();
        }}
        style={[styles.primaryBtn, { backgroundColor: p.accent, marginTop: 14 }]}
      >
        <Text style={[styles.primaryBtnText, { color: p.ink }]}>Start Your Wave</Text>
      </SpringPressable>
    </SpringSheet>
  );
}

/** Create Playlist Modal */
export function CreatePlaylistModal() {
  const p = usePalette();
  const open = useAppStore((s) => s.createPlaylistModalOpen);
  const setOpen = useAppStore((s) => s.setCreatePlaylistModalOpen);
  const createPlaylist = useAppStore((s) => s.createPlaylist);
  const navigate = useAppStore((s) => s.navigate);

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cover, setCover] = useState<string | undefined>(undefined);

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) setCover(res.assets[0].uri);
  };

  const submit = () => {
    const pl = createPlaylist({ name: name.trim() || undefined, description: desc.trim() || undefined, cover });
    setName("");
    setDesc("");
    setCover(undefined);
    setOpen(false);
    navigate({ name: "playlist", id: pl.id });
  };

  return (
    <SpringSheet visible={open} onClose={() => setOpen(false)}>
      <View style={styles.sheetHeader}>
        <Text style={[styles.sheetTitle, { color: p.text }]}>New Playlist</Text>
        <SpringPressable onPress={() => setOpen(false)} hitSlop={8}>
          <X size={18} color={p.text2} />
        </SpringPressable>
      </View>

      <View style={{ flexDirection: "row", gap: 14, alignItems: "center", marginBottom: 14 }}>
        <SpringPressable onPress={() => void pickCover()} style={[styles.coverPicker, { borderColor: p.lineStrong }]}>
          {cover ? (
            <Artwork uri={cover} size={76} radius={10} />
          ) : (
            <View style={{ alignItems: "center", gap: 4 }}>
              <ImagePlus size={20} color={p.text2} />
              <Text style={{ fontSize: 10.5, color: p.text3, fontWeight: "600" }}>Cover</Text>
            </View>
          )}
        </SpringPressable>
        <View style={{ flex: 1, gap: 10 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Playlist name"
            placeholderTextColor={p.text3}
            style={[styles.input, { color: p.text, borderColor: p.line }]}
          />
          <TextInput
            value={desc}
            onChangeText={setDesc}
            placeholder="Description (optional)"
            placeholderTextColor={p.text3}
            style={[styles.input, { color: p.text, borderColor: p.line }]}
          />
        </View>
      </View>

      <SpringPressable haptic onPress={submit} style={[styles.primaryBtn, { backgroundColor: p.accent }]}>
        <Text style={[styles.primaryBtnText, { color: p.ink }]}>Create Playlist</Text>
      </SpringPressable>
    </SpringSheet>
  );
}

/** novcept.com Account Modal */
export function AuthModal() {
  const p = usePalette();
  const open = useAppStore((s) => s.authModalOpen);
  const setOpen = useAppStore((s) => s.setAuthModalOpen);
  const authUser = useAppStore((s) => s.authUser);
  const displayName = useAppStore((s) => s.displayName);
  const profileAvatar = useAppStore((s) => s.profileAvatar);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const syncNow = useAppStore((s) => s.syncNow);
  const refreshAuthSession = useAppStore((s) => s.refreshAuthSession);
  const signOutAccount = useAppStore((s) => s.signOutAccount);
  const showToast = useAppStore((s) => s.showToast);

  const [mode, setMode] = useState<"signin" | "signup" | "otp">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [otpStep, setOtpStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setError(null);
    setNotice(null);
    setBusy(false);
  };

  const handlePasswordSignIn = async () => {
    reset();
    setBusy(true);
    const res = await signInWithPassword(email, password);
    if (res.error) {
      setBusy(false);
      setError(res.error);
      return;
    }
    await refreshAuthSession();
    setBusy(false);
    showToast("Signed in · Syncing PC library…");
    setOpen(false);
  };

  const handleSignUp = async () => {
    reset();
    if (!name.trim()) return setError("Enter a display name.");
    if (!validEmail(email)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    const res = await signUpWithPassword(email, password, name);
    if (res.error) {
      setBusy(false);
      setError(res.error);
      return;
    }
    if (res.signedIn) {
      await refreshAuthSession();
      setBusy(false);
      showToast(`Welcome, ${name.trim()}`);
      setOpen(false);
      return;
    }
    setBusy(false);
    setMode("signin");
    setNotice("Account created. Confirm your email, then sign in.");
  };

  const handleSendOtp = async () => {
    reset();
    if (!email.trim()) return setError("Enter your username or Gmail / email.");
    setBusy(true);
    const res = await sendEmailOtp(email);
    setBusy(false);
    if (res.error) setError(res.error);
    else {
      setOtpStep("code");
      setCode("");
      showToast("6-digit code sent to your email");
    }
  };

  const handleVerifyOtp = async () => {
    reset();
    setBusy(true);
    const res = await verifyEmailOtp(email, code);
    if (res.error) {
      setBusy(false);
      setError(res.error);
      return;
    }
    await refreshAuthSession();
    setBusy(false);
    showToast("Signed in · Syncing PC library…");
    setOpen(false);
  };

  const handleOAuth = async (provider: "google" | "discord") => {
    reset();
    setBusy(true);
    const res = await (provider === "google" ? signInWithGoogle() : signInWithDiscord());
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    await refreshAuthSession();
    if (useAppStore.getState().authUser) {
      showToast("Signed in · Syncing PC library…");
      setOpen(false);
    }
  };

  const shownName = authUser?.name || displayName || "Novcept Listener";

  return (
    <SpringSheet visible={open} onClose={() => setOpen(false)}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {authUser ? (
          <View>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: p.text }]}>novcept.com Account</Text>
              <SpringPressable onPress={() => setOpen(false)} hitSlop={8}>
                <X size={18} color={p.text2} />
              </SpringPressable>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 18 }}>
              <Artwork uri={profileAvatar || authUser.avatarUrl} size={56} radius={14} iconSize={24} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.rowTitle, { color: p.text, fontSize: 17 }]}>
                  {shownName}
                </Text>
                <Text numberOfLines={1} style={[styles.rowDesc, { color: p.text2 }]}>
                  {authUser.email || "Connected account"}
                </Text>
                <Text style={{ fontSize: 11.5, color: p.text3, marginTop: 3 }}>
                  {syncStatus === "syncing"
                    ? "Syncing with PC…"
                    : lastSyncedAt
                      ? `Synced · ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                      : "Cloud Sync active"}
                </Text>
              </View>
            </View>

            <SpringPressable
              disabled={syncStatus === "syncing"}
              haptic
              onPress={() => void syncNow(false)}
              style={[
                styles.primaryBtn,
                { backgroundColor: p.accent, marginBottom: 10, opacity: syncStatus === "syncing" ? 0.6 : 1 },
              ]}
            >
              <RefreshCw size={15} color={p.ink} />
              <Text style={[styles.primaryBtnText, { color: p.ink }]}>
                {syncStatus === "syncing" ? "Syncing…" : "Sync Now (PC ↔ iPhone)"}
              </Text>
            </SpringPressable>

            <SpringPressable
              haptic
              onPress={() => void signOutAccount().then(() => setOpen(false))}
              style={[styles.ghostBtn, { borderColor: p.line }]}
            >
              <LogOut size={15} color={p.text} />
              <Text style={[styles.ghostBtnText, { color: p.text }]}>Sign out</Text>
            </SpringPressable>
          </View>
        ) : (
          <View>
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              <NovceptLogo size={42} color={p.text} />
              <Text style={[styles.sheetTitle, { color: p.text, marginTop: 12 }]}>
                {mode === "signup" ? "Create Novcept account" : "Sign in to Novcept"}
              </Text>
              <Text style={[styles.sheetSub, { color: p.text2, textAlign: "center", marginTop: 4 }]}>
                Sign in with your PC account to transfer all liked songs, playlists, profile photo & stats.
              </Text>
            </View>

            {!backendEnabled ? (
              <Text style={{ color: p.danger, fontSize: 12.5, marginBottom: 12, textAlign: "center" }}>
                Supabase env missing — running in guest mode.
              </Text>
            ) : null}

            <View style={[styles.presetRow, { borderColor: p.line, marginBottom: 14 }]}>
              {(
                [
                  ["signin", "Sign In"],
                  ["signup", "Create"],
                  ["otp", "Email Code"],
                ] as const
              ).map(([k, label]) => (
                <SpringPressable
                  key={k}
                  haptic
                  scaleTo={0.95}
                  onPress={() => {
                    setMode(k);
                    setOtpStep("email");
                    reset();
                  }}
                  style={[styles.presetBtn, mode === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
                >
                  <Text style={[styles.presetText, { color: mode === k ? p.text : p.text2 }]}>{label}</Text>
                </SpringPressable>
              ))}
            </View>

            {notice ? <Text style={[styles.noticeText, { color: p.text2 }]}>{notice}</Text> : null}
            {error ? <Text style={[styles.errorText, { color: p.danger }]}>{error}</Text> : null}

            {mode === "signin" ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Username or Gmail / email"
                  placeholderTextColor={p.text3}
                  style={[styles.input, { color: p.text, borderColor: p.line }]}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Password"
                  placeholderTextColor={p.text3}
                  style={[styles.input, { color: p.text, borderColor: p.line }]}
                />
                <SpringPressable
                  disabled={busy}
                  haptic
                  onPress={() => void handlePasswordSignIn()}
                  style={[styles.primaryBtn, { backgroundColor: p.accent, opacity: busy ? 0.6 : 1 }]}
                >
                  {busy ? <ActivityIndicator size="small" color={p.ink} /> : null}
                  <Text style={[styles.primaryBtnText, { color: p.ink }]}>Sign In</Text>
                </SpringPressable>
              </View>
            ) : null}

            {mode === "signup" ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Display name"
                  placeholderTextColor={p.text3}
                  style={[styles.input, { color: p.text, borderColor: p.line }]}
                />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Username or Gmail / email"
                  placeholderTextColor={p.text3}
                  style={[styles.input, { color: p.text, borderColor: p.line }]}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Password (8+ characters)"
                  placeholderTextColor={p.text3}
                  style={[styles.input, { color: p.text, borderColor: p.line }]}
                />
                <SpringPressable
                  disabled={busy}
                  haptic
                  onPress={() => void handleSignUp()}
                  style={[styles.primaryBtn, { backgroundColor: p.accent, opacity: busy ? 0.6 : 1 }]}
                >
                  {busy ? <ActivityIndicator size="small" color={p.ink} /> : null}
                  <Text style={[styles.primaryBtnText, { color: p.ink }]}>Create Account</Text>
                </SpringPressable>
              </View>
            ) : null}

            {mode === "otp" ? (
              otpStep === "email" ? (
                <View style={{ gap: 10 }}>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    placeholderTextColor={p.text3}
                    style={[styles.input, { color: p.text, borderColor: p.line }]}
                  />
                  <SpringPressable
                    disabled={busy}
                    haptic
                    onPress={() => void handleSendOtp()}
                    style={[styles.primaryBtn, { backgroundColor: p.accent, opacity: busy ? 0.6 : 1 }]}
                  >
                    <Mail size={15} color={p.ink} />
                    <Text style={[styles.primaryBtnText, { color: p.ink }]}>Send 6-digit code</Text>
                  </SpringPressable>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <TextInput
                    value={code}
                    onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="000000"
                    placeholderTextColor={p.text3}
                    style={[
                      styles.input,
                      { color: p.text, borderColor: p.line, textAlign: "center", fontSize: 20, letterSpacing: 8 },
                    ]}
                  />
                  <SpringPressable
                    disabled={busy || code.length < 6}
                    haptic
                    onPress={() => void handleVerifyOtp()}
                    style={[styles.primaryBtn, { backgroundColor: p.accent, opacity: busy || code.length < 6 ? 0.5 : 1 }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: p.ink }]}>Verify & Sign In</Text>
                  </SpringPressable>
                </View>
              )
            ) : null}

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: p.line }]} />
              <Text style={{ fontSize: 11.5, color: p.text3 }}>or continue with</Text>
              <View style={[styles.dividerLine, { backgroundColor: p.line }]} />
            </View>

            <View style={{ gap: 8 }}>
              <SpringPressable
                disabled={busy}
                haptic
                onPress={() => void handleOAuth("google")}
                style={[styles.ghostBtn, { borderColor: p.line }]}
              >
                <Text style={[styles.ghostBtnText, { color: p.text }]}>Continue with Google</Text>
              </SpringPressable>
              <SpringPressable
                disabled={busy}
                haptic
                onPress={() => void handleOAuth("discord")}
                style={[styles.ghostBtn, { borderColor: p.line }]}
              >
                <Text style={[styles.ghostBtnText, { color: p.text }]}>Continue with Discord</Text>
              </SpringPressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SpringSheet>
  );
}

/** Bottom Action Sheet for Tracks / Playlists / Mixes */
export function ActionSheetModal({ inline = false }: { inline?: boolean }) {
  const p = usePalette();
  const sheet = useAppStore((s) => s.actionSheet);
  const fullscreen = useAppStore((s) => s.fullscreen);
  const close = useAppStore((s) => s.closeActionSheet);

  const shouldShow = inline ? sheet.open && fullscreen : sheet.open && !fullscreen;

  return (
    <SpringSheet visible={shouldShow} onClose={close} inline={inline}>
      {sheet.title ? (
        <View style={[styles.actionHeader, { borderBottomColor: p.line }]}>
          {sheet.artwork ? <Artwork uri={sheet.artwork} size={44} radius={9} iconSize={16} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.rowTitle, { color: p.text }]}>
              {sheet.title}
            </Text>
            {sheet.subtitle ? (
              <Text numberOfLines={1} style={[styles.rowDesc, { color: p.text2 }]}>
                {sheet.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
        {sheet.items.map((item, idx) => (
          <SpringPressable
            key={`${item.label}-${idx}`}
            haptic
            scaleTo={0.985}
            onPress={() => {
              close();
              item.onSelect();
            }}
            style={styles.actionRow}
          >
            <Text style={{ fontSize: 15, fontWeight: "600", color: item.danger ? p.danger : p.text }}>
              {item.label}
            </Text>
          </SpringPressable>
        ))}
      </ScrollView>
    </SpringSheet>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdropDim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    maxHeight: "88%",
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.24)",
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  sheetSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  smallGhostBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.09)",
  },
  smallGhostText: {
    fontSize: 12,
    fontWeight: "600",
  },
  presetRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    gap: 3,
    marginBottom: 12,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  presetText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: "600",
  },
  rowDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepVal: {
    minWidth: 66,
    textAlign: "center",
    fontSize: 13.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  fxLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
    marginBottom: 7,
    marginTop: 2,
  },
  quickModeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 14,
  },
  quickModeIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.09)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickBadge: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  reverbBlock: {
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  reverbTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  sliderTouch: {
    height: 28,
    justifyContent: "center",
  },
  sliderTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.14)",
    overflow: "hidden",
  },
  sliderFill: {
    height: "100%",
    borderRadius: 3,
  },
  sliderThumb: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: -8,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  eqChip: {
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  eqBoard: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  eqCol: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  eqDb: {
    fontSize: 9.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  eqTrackTouch: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  eqTrackRail: {
    width: 7,
    height: "100%",
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  eqZeroMark: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.35)",
    zIndex: 2,
  },
  eqTrackFill: {
    width: "100%",
    borderRadius: 4,
  },
  eqFreq: {
    fontSize: 9.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  dspNote: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 12,
  },
  modeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  input: {
    height: 44,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  coverPicker: {
    width: 78,
    height: 78,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  ghostBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.07)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ghostBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  noticeText: {
    fontSize: 12.5,
    marginBottom: 10,
    padding: 10,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  errorText: {
    fontSize: 12.5,
    marginBottom: 10,
    padding: 10,
    borderRadius: 9,
    backgroundColor: "rgba(229,72,77,0.14)",
  },
  actionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 14,
    marginBottom: 6,
    borderBottomWidth: 1,
  },
  actionRow: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
});
