// the app's Text and TextInput: the react native ones with the Novcept typefaces.
// every screen imports these instead of react-native's, so a style only says `fontWeight`
// (or `fontFamily: fonts.display` for headlines) and the right face file is picked here.
// one file per weight (not one family with weights): ios, android and web then all resolve
// the same face, and nothing is synthesized (a faux bold looks smeared).
import type { ComponentProps } from "react";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextStyle } from "react-native";
import { faceFor } from "./fonts";
import { useCurrentLanguage } from "../i18n";

// `system`: the language's script (arabic, devanagari, cjk, hangul) has no glyphs in our faces, so the
// platform's own font is used, with the real weight (the bundled faces only know latin and cyrillic)
function withFace(style: StyleProp<TextStyle>, system: boolean): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (system) {
    // tracking would pull joined scripts (arabic, devanagari) apart
    const { fontFamily: _face, letterSpacing: _tracking, ...rest } = flat;
    return rest;
  }
  return { ...flat, fontFamily: faceFor(flat.fontFamily, flat.fontWeight), fontWeight: "normal" };
}

// react 19: `ref` is an ordinary prop and passes straight through
export function Text({ style, ...rest }: ComponentProps<typeof RNText>) {
  const system = Boolean(useCurrentLanguage().systemFont);
  return <RNText {...rest} style={withFace(style, system)} />;
}

export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  const system = Boolean(useCurrentLanguage().systemFont);
  return <RNTextInput {...rest} style={withFace(style, system)} />;
}
/** the instance type, for `useRef<TextInput>(null)` */
export type TextInput = RNTextInput;

export type { TextProps, TextInputProps } from "react-native";
