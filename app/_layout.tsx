import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { hasLiquidGlass } from "../src/ui/Glass";
import { colors } from "../src/ui/theme";

// native form sheets: liquid glass on ios 26, a dark card before that
const sheet = (detents: number[]) => ({
  presentation: "formSheet" as const,
  sheetAllowedDetents: detents,
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
  contentStyle: { backgroundColor: hasLiquidGlass ? "transparent" : colors.surface },
});

export default function RootLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="collection/[kind]/[id]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="mix/[id]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="settings" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="stats" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="list/[kind]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="playlist/[id]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="category/[id]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="add-songs/[addTo]" options={{ animation: "slide_from_bottom" }} />
        <Stack.Screen
          name="menu"
          options={{ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }}
        />
        <Stack.Screen name="track-menu" options={sheet([0.72, 1])} />
        <Stack.Screen name="add-to-playlist" options={sheet([0.7, 1])} />
        <Stack.Screen name="effects" options={sheet([0.85, 1])} />
        <Stack.Screen
          name="player"
          options={{ presentation: "modal", gestureEnabled: true, contentStyle: { backgroundColor: "#000" } }}
        />
      </Stack>
    </View>
  );
}
