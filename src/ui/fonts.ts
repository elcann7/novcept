// novcept typefaces (all SIL OFL, see assets/fonts/OFL-*.txt), renamed as the OFL asks for modified cuts:
// - NovceptText: Onest, static cuts 400-800. latin incl. azerbaijani (ə Ə ğ ı İ ş), cyrillic, vietnamese.
// - NovceptDisplay: Archivo at width 75 (condensed), 700 and 800, with Oswald's cyrillic merged in,
//   scaled to Archivo's cap height. tall, poster-like headlines: the brand's voice, used only for titles.
// scripts neither covers (arabic, devanagari, cjk, korean, thai) fall back to the system font per glyph.
import type { TextStyle } from "react-native";

export const fontFiles = {
  "NovceptText-Regular": require("../../assets/fonts/NovceptText-Regular.ttf"),
  "NovceptText-Medium": require("../../assets/fonts/NovceptText-Medium.ttf"),
  "NovceptText-SemiBold": require("../../assets/fonts/NovceptText-SemiBold.ttf"),
  "NovceptText-Bold": require("../../assets/fonts/NovceptText-Bold.ttf"),
  "NovceptText-ExtraBold": require("../../assets/fonts/NovceptText-ExtraBold.ttf"),
  "NovceptDisplay-Bold": require("../../assets/fonts/NovceptDisplay-Bold.ttf"),
  "NovceptDisplay-ExtraBold": require("../../assets/fonts/NovceptDisplay-ExtraBold.ttf"),
} as const;

/** put in a style as `fontFamily` to get the headline face; `fontWeight` 800 picks its heavier cut */
export const fonts = {
  text: "NovceptText",
  display: "NovceptDisplay",
} as const;

const weightOf = (weight: TextStyle["fontWeight"]): number => {
  if (weight === undefined || weight === "normal") return 400;
  if (weight === "bold") return 700;
  const n = typeof weight === "number" ? weight : Number.parseInt(weight, 10);
  return Number.isFinite(n) ? n : 400;
};

/** the face file for a style: a family (ours, or none) plus a weight */
export function faceFor(family: string | undefined, weight: TextStyle["fontWeight"]): string {
  const w = weightOf(weight);
  if (family?.startsWith(fonts.display)) return w >= 800 ? "NovceptDisplay-ExtraBold" : "NovceptDisplay-Bold";
  // a full face name passed through untouched (e.g. "NovceptText-Medium")
  if (family && family in fontFiles) return family;
  if (w >= 800) return "NovceptText-ExtraBold";
  if (w >= 700) return "NovceptText-Bold";
  if (w >= 600) return "NovceptText-SemiBold";
  if (w >= 500) return "NovceptText-Medium";
  return "NovceptText-Regular";
}
