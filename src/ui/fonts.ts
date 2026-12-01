// novcept typefaces (both SIL OFL, see assets/fonts/OFL-*.txt)
// - text: Host Grotesk, static cuts 400-800. covers ə Ə ğ ı İ ş; tabular digits by default.
// - display: Archivo at width 75 (condensed), 700 and 800, renamed NovceptDisplay as the OFL asks for
//   a modified cut. tall, poster-like headlines: the brand's voice, used only for titles.
import type { TextStyle } from "react-native";

export const fontFiles = {
  "HostGrotesk-Regular": require("../../assets/fonts/HostGrotesk-Regular.ttf"),
  "HostGrotesk-Medium": require("../../assets/fonts/HostGrotesk-Medium.ttf"),
  "HostGrotesk-SemiBold": require("../../assets/fonts/HostGrotesk-SemiBold.ttf"),
  "HostGrotesk-Bold": require("../../assets/fonts/HostGrotesk-Bold.ttf"),
  "HostGrotesk-ExtraBold": require("../../assets/fonts/HostGrotesk-ExtraBold.ttf"),
  "NovceptDisplay-Bold": require("../../assets/fonts/NovceptDisplay-Bold.ttf"),
  "NovceptDisplay-ExtraBold": require("../../assets/fonts/NovceptDisplay-ExtraBold.ttf"),
} as const;

/** put in a style as `fontFamily` to get the headline face; `fontWeight` 800 picks its heavier cut */
export const fonts = {
  text: "HostGrotesk",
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
  // a full face name passed through untouched (e.g. "HostGrotesk-Medium")
  if (family && family in fontFiles) return family;
  if (w >= 800) return "HostGrotesk-ExtraBold";
  if (w >= 700) return "HostGrotesk-Bold";
  if (w >= 600) return "HostGrotesk-SemiBold";
  if (w >= 500) return "HostGrotesk-Medium";
  return "HostGrotesk-Regular";
}
