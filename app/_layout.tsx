import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { fontFiles } from "../src/ui/fonts";
import "../src/store/wave";
import { startPlayTracking } from "../src/services/playTracker";
import { initAuth } from "../src/backend/auth";
import { colors } from "../src/ui/theme";
import { useDesktop } from "../src/ui/desktop/desktop";
import { useCurrentLanguage } from "../src/i18n";
import { DesktopShell } from "../src/ui/desktop/Shell";

// native form sheets: always a solid card (the glass let the blurred player show through the text)
const sheet = (detents: number[]) => ({
  presentation: "formSheet" as const,
  sheetAllowedDetents: detents,
  sheetGrabberVisible: true,
  // dragging inside the sheet must never grow it or hand the touch to the sheet
  sheetExpandsWhenScrolledToEdge: false,
  sheetCornerRadius: 28,
  contentStyle: { backgroundColor: colors.surface },
});

// pc: the same screens float over the page (side panel / centered card)
const floating = {
  presentation: "transparentModal" as const,
  animation: "fade" as const,
  contentStyle: { backgroundColor: "transparent" },
};

// keep the splash up until the typefaces are in, so no screen flashes in a fallback font
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const fontsReady = fontsLoaded || Boolean(fontError);
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);
  const desktop = useDesktop();
  // right-to-left languages: native flips with I18nManager (see src/i18n), the web preview with `dir`
  const rtl = Boolean(useCurrentLanguage().rtl);
  useEffect(() => startPlayTracking(), []);
  // the optional account: restores the session (does nothing without a backend)
  useEffect(() => initAuth(), []);
  if (!fontsReady) return null;
  const desktopCardBg = {
    backgroundColor: "#09090B",
    ...(Platform.OS === "web"
      ? ({
          backgroundImage:
            "radial-gradient(ellipse 84% 58% at 14% -8%, rgba(var(--nv-rgb, 118, 124, 152), 0.30), transparent 62%), radial-gradient(ellipse 68% 52% at 88% 12%, rgba(var(--nv-rgb2, 72, 82, 116), 0.18), transparent 60%)",
        } as object)
      : null),
  };

  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        // pc: opaque dark studio canvas tinted via --nv-rgb CSS vars so inactive stack screens NEVER bleed through
        contentStyle: desktop ? desktopCardBg : { backgroundColor: colors.bg },
        ...(desktop ? { animation: "fade" as const } : null),
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="collection/[kind]/[id]" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="mix/[id]" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="onboarding" options={{ animation: "fade", gestureEnabled: false }} />
      <Stack.Screen name="settings" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="language" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="stats" options={{ animation: "none" }} />
      <Stack.Screen name="profile" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="account/sign-in" options={{ animation: desktop ? "fade" : "slide_from_bottom" }} />
      <Stack.Screen name="account/code" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="edit-profile" options={desktop ? floating : sheet([0.7, 1])} />
      <Stack.Screen name="list/[kind]" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="playlist/[id]" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="category/[id]" options={{ animation: desktop ? "fade" : "slide_from_right" }} />
      <Stack.Screen name="add-songs/[addTo]" options={{ animation: desktop ? "fade" : "slide_from_bottom" }} />
      <Stack.Screen
        name="menu"
        options={{ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }}
      />
      <Stack.Screen name="track-menu" options={desktop ? floating : sheet([0.72, 1])} />
      <Stack.Screen name="add-to-playlist" options={desktop ? floating : sheet([0.7, 1])} />
      <Stack.Screen name="wave-tune" options={desktop ? floating : sheet([0.4])} />
      <Stack.Screen name="effects" options={desktop ? floating : sheet([0.85, 1])} />
      <Stack.Screen
        name="player"
        options={{
          presentation: desktop ? "fullScreenModal" : "modal",
          animation: desktop ? "fade" : undefined,
          gestureEnabled: true,
          contentStyle: { backgroundColor: colors.black },
        }}
      />
    </Stack>
  );
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }} {...(Platform.OS === "web" ? { dir: rtl ? "rtl" : "ltr" } : null)}>
      <StatusBar style="light" />
      {desktop ? (
        // navigation's default theme paints scenes light grey; make it see-through so the shell's backdrop shows
        <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: "transparent", card: "transparent" } }}>
          <DesktopShell>{stack}</DesktopShell>
        </ThemeProvider>
      ) : (
        stack
      )}
      </View>
    </GestureHandlerRootView>
  );
}
