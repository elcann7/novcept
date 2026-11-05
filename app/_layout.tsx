import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { TrackMenuHost } from "../src/ui/TrackMenu";
import { colors } from "../src/ui/theme";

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
        <Stack.Screen
          name="player"
          options={{ presentation: "modal", gestureEnabled: true, contentStyle: { backgroundColor: "#000" } }}
        />
      </Stack>
      <TrackMenuHost />
    </View>
  );
}
