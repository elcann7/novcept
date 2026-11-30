// echo design tokens: one source of truth for color, type and spacing.
// spotify-like dark structure, a single amber accent used only for functional states
// (primary play/pause, active tab, liked heart, toggles on, progress fill, selected segment).
import { Platform } from "react-native";

/** pc build: web and a wide window at load time (the electron app) */
export const IS_PC = Platform.OS === "web" && typeof window !== "undefined" && window.innerWidth >= 820;

export const colors = {
  bg: "#121212",
  surface: "#1C1C1C",
  elevated: "#282828",
  line: "rgba(255,255,255,0.08)",
  text: "#FFFFFF",
  secondary: "#B3B3B3",
  /** never on `elevated` (4.27:1) */
  tertiary: "#8A8A8A",
  accent: "#FFB547",
  onAccent: "#121212",
  accentSoft: "rgba(255,181,71,0.14)",
  success: "#34D399",
  danger: "#FF6B6B",
  overlay: "rgba(0,0,0,0.55)",
  scrim: "rgba(18,18,18,0.72)",
  /** pure black: the pc window behind the panels, the full-bleed player */
  black: "#000000",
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
export const bgAlpha = (a: number) => `rgba(18,18,18,${a})`;

/** muted tints for the search category tiles; white text on every one is >= 4.5:1 (checked by script) */
export const categoryTints = [
  "#B3311A", // pop
  "#8F4A0C", // hip-hop
  "#76559A", // r&b
  "#2B4A8C", // electronic
  "#9A2A86", // rock
  "#B8154D", // latin
  "#1B7013", // k-pop
  "#3E6E86", // slowed
  "#1F7260", // chill
  "#B13800", // workout
  "#5E4AD6", // romantic
  "#6A4A6A", // sad
  "#C21227", // turk pop
  "#0E6B55", // rus
  "#0B62C4", // azeri
  "#6B6B6B", // classic
];

/** flat cover fills for liked / downloads / recent (white icon on top, >= 6:1) */
export const coverTints = {
  liked: "#4A3AA8",
  downloads: "#1F6F5C",
  recent: "#8A4A1F",
  empty: "#3A3A3A",
};

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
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

export const type = {
  display: { fontSize: 34, fontWeight: "700" as const, letterSpacing: -0.8, color: colors.text },
  largeTitle: { fontSize: 28, fontWeight: "700" as const, letterSpacing: -0.5, color: colors.text },
  title: { fontSize: 22, fontWeight: "700" as const, letterSpacing: -0.3, color: colors.text },
  headline: { fontSize: 17, fontWeight: "600" as const, letterSpacing: -0.2, color: colors.text },
  body: { fontSize: 15, fontWeight: "400" as const, color: colors.text },
  bodyStrong: { fontSize: 15, fontWeight: "600" as const, color: colors.text },
  subhead: { fontSize: 14, fontWeight: "400" as const, color: colors.secondary },
  caption: { fontSize: 12, fontWeight: "500" as const, color: colors.tertiary },
  micro: { fontSize: 11, fontWeight: "600" as const, letterSpacing: 0.2, color: colors.secondary },
};

export const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** a screen's own background: solid on the phone (a transparent one shows the system
 *  background, light gray in light mode); on pc the shell paints the backdrop behind pages */
export const screenBg = IS_PC ? "transparent" : colors.bg;
