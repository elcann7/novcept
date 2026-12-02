// echo design tokens: one source of truth for color, type and spacing.
// monochrome chrome: dark neutrals and a white accent for functional states; all color comes from artwork
// (tidal / apple music style). was: spotify-like dark structure with a single accent used only for functional states
// (primary play/pause, active tab, liked heart, toggles on, progress fill, selected segment).
import { Platform } from "react-native";
import { fonts } from "./fonts";

export { fonts };

/** pc build: web and a wide window at load time (the electron app) */
export const IS_PC = Platform.OS === "web" && typeof window !== "undefined" && window.innerWidth >= 820;

export const colors = {
  bg: "#09090B",
  surface: "#131316",
  elevated: "#18181C",
  line: "rgba(255,255,255,0.06)",
  text: "#F5F5F7",
  secondary: "rgba(245,245,247,0.62)",
  tertiary: "rgba(245,245,247,0.38)",
  accent: "#F5F5F7",
  onAccent: "#0B0B0D",
  accentSoft: "rgba(255,255,255,0.12)",
  danger: "#E5484D",
  overlay: "rgba(0,0,0,0.55)",
  scrim: "rgba(9,9,11,0.72)",
  /** the pc window behind the panels, the full-bleed player (Quiet Obsidian: same as bg) */
  black: "#09090B",
  white: "#FFFFFF",
};

/** pc panel surfaces (library, page, now playing), derived from the one palette */
export const panel = {
  window: colors.black,
  bg: colors.bg,
  hover: colors.surface,
  elevated: colors.elevated,
  hairline: colors.line,
  /** pc hover for elevated chips/buttons */
  elevatedHover: "#333333",
};

/** translucent white/black layers over artwork, borders and hovers */
export const whiteAlpha = (a: number) => `rgba(255,255,255,${a})`;
export const blackAlpha = (a: number) => `rgba(0,0,0,${a})`;
export const bgAlpha = (a: number) => `rgba(9,9,11,${a})`;

/** cover fills for liked / downloads / recent / empty: neutral, the only color on screen is artwork */
export const coverTints = {
  liked: colors.elevated,
  downloads: colors.elevated,
  recent: colors.elevated,
  empty: colors.elevated,
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
};

export const space = (n: number) => n * 4;

export const fontSize = {
  nano: 10,
  micro: 11,
  caption: 12,
  small: 13,
  subhead: 14,
  body: 15,
  md: 16,
  headline: 17,
  lg: 18,
  xl: 20,
  title: 22,
  xxl: 24,
  stat: 28,
  largeTitle: 28,
  display: 34,
  hero: 40,
} as const;

export const lineHeight = {
  small: 18,
  body: 22,
  title: 28,
  display: 40,
} as const;

// headlines are set in the condensed display face (poster-like, the brand's voice); everything a
// person reads in a list or a control stays in Host Grotesk. condensed type needs more size than a
// regular grotesk to carry the same weight, hence 44/34/28 instead of 34/28/22.
export const type = {
  display: { fontFamily: fonts.display, fontSize: 44, fontWeight: "800" as const, letterSpacing: -0.4, lineHeight: 46, color: colors.text },
  largeTitle: { fontFamily: fonts.display, fontSize: 34, fontWeight: "800" as const, letterSpacing: -0.3, lineHeight: 36, color: colors.text },
  title: { fontFamily: fonts.display, fontSize: 28, fontWeight: "700" as const, letterSpacing: -0.2, lineHeight: 30, color: colors.text },
  headline: { fontSize: 17, fontWeight: "600" as const, letterSpacing: -0.2, color: colors.text },
  body: { fontSize: 15, fontWeight: "400" as const, letterSpacing: -0.1, color: colors.text },
  bodyStrong: { fontSize: 15, fontWeight: "600" as const, letterSpacing: -0.1, color: colors.text },
  subhead: { fontSize: 14, fontWeight: "400" as const, color: colors.secondary },
  caption: { fontSize: 12, fontWeight: "500" as const, color: colors.tertiary },
  micro: { fontSize: 11, fontWeight: "600" as const, letterSpacing: 0.4, color: colors.secondary },
};

export const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** a screen's own background: solid on the phone (a transparent one shows the system
 *  background, light gray in light mode); on pc the shell paints the backdrop behind pages */
export const screenBg = IS_PC ? "transparent" : colors.bg;
