// Novcept Text & TextInput:
// - On web/PC: crisp Plus Jakarta Sans (700/800) for display headings + Inter (400-700) for UI/body,
//   preserving real fontWeight (never flattening bold weights to "normal" or forcing condensed Archivo).
// - On native mobile: preserves the bundled NovceptText / NovceptDisplay font files.
import type { ComponentProps } from "react";
import { Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextStyle } from "react-native";
import { faceFor, fonts } from "./fonts";
import { useCurrentLanguage } from "../i18n";

function numericWeight(weight: TextStyle["fontWeight"]): number {
  if (weight === "bold") return 700;
  if (weight === undefined || weight === "normal") return 400;
  const n = typeof weight === "number" ? weight : Number.parseInt(weight, 10);
  return Number.isFinite(n) ? n : 400;
}

function withFace(style: StyleProp<TextStyle>, system: boolean): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (system) {
    const { fontFamily: _face, letterSpacing: _tracking, ...rest } = flat;
    return rest;
  }
  if (Platform.OS === "web") {
    const w = numericWeight(flat.fontWeight);
    const size = typeof flat.fontSize === "number" ? flat.fontSize : 14;
    const isDisplay =
      Boolean(flat.fontFamily?.startsWith(fonts.display)) ||
      (size >= 20 && w >= 700);
    return {
      ...flat,
      fontFamily: isDisplay
        ? "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif"
        : "'Inter', system-ui, -apple-system, sans-serif",
      fontWeight: String(w) as TextStyle["fontWeight"],
    };
  }
  return { ...flat, fontFamily: faceFor(flat.fontFamily, flat.fontWeight), fontWeight: "normal" };
}

export function Text({ style, ...rest }: ComponentProps<typeof RNText>) {
  const system = Boolean(useCurrentLanguage().systemFont);
  return <RNText {...rest} style={withFace(style, system)} />;
}

export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  const system = Boolean(useCurrentLanguage().systemFont);
  return <RNTextInput {...rest} style={withFace(style, system)} />;
}

export type TextInput = RNTextInput;
export type { TextProps, TextInputProps } from "react-native";
