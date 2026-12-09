import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PixelMosaicBackdrop } from "./PixelMosaicBackdrop";
import { usePalette } from "./NovceptKit";
import type { TabKey } from "../types/music";

export function TabPageShell({ tab, children }: { tab?: TabKey; children: React.ReactNode }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: p.bg }]}>
      <PixelMosaicBackdrop variant="screen" tab={tab} />
      <View style={[styles.content, { paddingTop: insets.top }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
