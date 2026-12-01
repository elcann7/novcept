import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Animated, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { Press } from "../../src/ui/Press";
import { Text, TextInput } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendCode, verifyCode } from "../../src/backend/auth";
import { IconButton } from "../../src/ui/components";
import { colors, fontSize, radius, screenBg, space, type } from "../../src/ui/theme";
import { useT } from "../../src/i18n";

const LENGTH = 6;
const RESEND_AFTER = 30;

// step 2 of the optional account: the 6-digit code from the email.
// one real (invisible) input holds the digits, six boxes only draw them: typing advances by itself,
// a pasted code fills every box, and the system's "code from email" suggestion works.
export default function CodeScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  const [wait, setWait] = useState(RESEND_AFTER);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const fail = (message: string) => {
    setError(message);
    setCode("");
    Animated.sequence(
      [8, -8, 5, -5, 0].map((to) => Animated.timing(shake, { toValue: to, duration: 55, useNativeDriver: Platform.OS !== "web" })),
    ).start();
    input.current?.focus();
  };

  const submit = async (value: string) => {
    if (busy || value.length !== LENGTH) return;
    setBusy(true);
    setError(null);
    const problem = await verifyCode(email, value);
    setBusy(false);
    if (problem) return fail(problem);
    // back to wherever the account was offered from: past the code and email screens
    try {
      router.dismiss(2);
    } catch {
      router.replace("/");
    }
  };

  const change = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, LENGTH);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === LENGTH) void submit(digits);
  };

  const resend = async () => {
    if (wait > 0 || busy) return;
    setWait(RESEND_AFTER);
    const problem = await sendCode(email);
    if (problem) setError(problem);
  };

  const active = Math.min(code.length, LENGTH - 1);

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label={t("common.back")} />
      </View>

      <View style={styles.head}>
        <Text style={type.largeTitle}>{t("account.enterCode")}</Text>
        <Text style={styles.email} numberOfLines={1}>
          {email}
        </Text>
      </View>

      <Animated.View style={[styles.boxes, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length: LENGTH }, (_, i) => {
          const on = focused && i === active && !busy;
          return (
            <View key={i} style={[styles.box, on && styles.boxActive, error ? styles.boxError : null, busy && { opacity: 0.5 }]}>
              <Text style={styles.digit}>{code[i] ?? ""}</Text>
            </View>
          );
        })}
        <TextInput
          ref={input}
          value={code}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.hidden}
          autoFocus
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={LENGTH + 2}
          caretHidden
          editable={!busy}
          accessibilityLabel={t("account.code")}
        />
      </Animated.View>
      <Text style={styles.error} numberOfLines={2}>
        {error ?? " "}
      </Text>

      <View style={[styles.foot, { paddingBottom: insets.bottom + space(4) }]}>
        <Press scale="button" onPress={resend} disabled={wait > 0 || busy} hitSlop={10} >
          <Text style={[styles.link, wait > 0 && { color: colors.tertiary }]}>{wait > 0 ? t("account.resendIn", { seconds: wait }) : t("account.resend")}</Text>
        </Press>
        <Press scale="button" onPress={() => router.back()} hitSlop={10} >
          <Text style={styles.link}>{t("account.changeEmail")}</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { paddingHorizontal: space(2), alignItems: "flex-start" },
  head: { paddingHorizontal: space(4), paddingTop: space(4) },
  email: { color: colors.secondary, fontSize: fontSize.body, marginTop: space(1) },
  boxes: { flexDirection: "row", justifyContent: "space-between", gap: space(2), paddingHorizontal: space(4), marginTop: space(10) },
  box: {
    flex: 1,
    maxWidth: 56,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.elevated,
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  boxActive: { borderColor: colors.text },
  boxError: { borderColor: colors.danger },
  digit: { color: colors.text, fontSize: 26, fontWeight: "700", fontVariant: ["tabular-nums"] },
  // sits over the boxes, invisible: a tap on any box lands on it
  hidden: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: 0, color: "transparent", fontSize: 1, borderWidth: 0, backgroundColor: "transparent", ...({ outlineStyle: "none" } as object) },
  error: { color: colors.danger, fontSize: fontSize.small, marginTop: space(3), paddingHorizontal: space(4), minHeight: 18 },
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: space(4), paddingTop: space(3) },
  link: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
});
