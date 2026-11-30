import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { colors, panel, whiteAlpha, blackAlpha } from "../theme";
import { useDesktop } from "./desktop";

// on the phone these screens are native sheets; on the pc they become a side panel
// (effects) or a centered card (menus) over the page, and a click outside closes them.

export function SidePanel({ children, width = 430 }: { children: ReactNode; width?: number }) {
  const desktop = useDesktop();
  if (!desktop) return <View style={styles.sheet}>{children}</View>;
  return (
    <View style={styles.fill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: blackAlpha(0.28) }]} onPress={() => router.back()} />
      <View
        style={[
          styles.panel,
          { width, bottom: 8 },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export function CenterCard({ children, width = 520 }: { children: ReactNode; width?: number }) {
  const desktop = useDesktop();
  if (!desktop) return <View style={styles.sheet}>{children}</View>;
  return (
    <View style={[styles.fill, { alignItems: "center", justifyContent: "center" }]}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: blackAlpha(0.5) }]} onPress={() => router.back()} />
      <View style={[styles.card, { width }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // native sheets are glass on ios 26: the content paints its own solid background
  sheet: { flex: 1, backgroundColor: colors.surface },
  panel: {
    position: "absolute",
    top: 8,
    right: 8,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: panel.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: whiteAlpha(0.07),
  },
  card: {
    height: "78%",
    maxHeight: 680,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: panel.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: whiteAlpha(0.07),
  },
});
