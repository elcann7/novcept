// səda design tokens: a dark, warm palette. apple music's big titles and glass,
// spotify's dense shelves and tinted player; one rose accent instead of red/green.
export const colors = {
  bg: "#0B0B0D",
  surface: "#141418",
  elevated: "#1C1C22",
  line: "rgba(255,255,255,0.08)",
  text: "#F5F5F7",
  secondary: "#A1A1AA",
  tertiary: "#6B6B75",
  accent: "#FF4D6A",
  accentSoft: "rgba(255,77,106,0.16)",
  success: "#34D399",
  overlay: "rgba(0,0,0,0.55)",
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 22,
  pill: 999,
};

export const space = (n: number) => n * 4;

export const type = {
  largeTitle: { fontSize: 32, fontWeight: "800" as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 22, fontWeight: "700" as const, letterSpacing: -0.3, color: colors.text },
  headline: { fontSize: 17, fontWeight: "600" as const, letterSpacing: -0.2, color: colors.text },
  body: { fontSize: 15, fontWeight: "400" as const, color: colors.text },
  subhead: { fontSize: 14, fontWeight: "400" as const, color: colors.secondary },
  caption: { fontSize: 12, fontWeight: "500" as const, color: colors.tertiary },
};

export const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
