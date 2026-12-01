// the app's Text and TextInput: the react native ones with the Novcept typefaces.
// every screen imports these instead of react-native's, so a style only says `fontWeight`
// (or `fontFamily: fonts.display` for headlines) and the right face file is picked here.
// one file per weight (not one family with weights): ios, android and web then all resolve
// the same face, and nothing is synthesized (a faux bold looks smeared).
import type { ComponentProps } from "react";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextStyle } from "react-native";
import { faceFor } from "./fonts";

function withFace(style: StyleProp<TextStyle>): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  return { ...flat, fontFamily: faceFor(flat.fontFamily, flat.fontWeight), fontWeight: "normal" };
}

// react 19: `ref` is an ordinary prop and passes straight through
export function Text({ style, ...rest }: ComponentProps<typeof RNText>) {
  return <RNText {...rest} style={withFace(style)} />;
}

export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...rest} style={withFace(style)} />;
}
/** the instance type, for `useRef<TextInput>(null)` */
export type TextInput = RNTextInput;

export type { TextProps, TextInputProps } from "react-native";
