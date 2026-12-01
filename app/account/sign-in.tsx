import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { Press } from "../../src/ui/Press";
import { Text, TextInput } from "../../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendCode, validEmail } from "../../src/backend/auth";
import { backendEnabled } from "../../src/backend/supabase";
import { Logo } from "../../src/ui/Logo";
import { colors, fontSize, radius, screenBg, space, type } from "../../src/ui/theme";
import { useT } from "../../src/i18n";

// step 1 of the optional account: the email the code is sent to
export default function SignInScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);

  useEffect(() => {
    if (!backendEnabled) router.back();
  }, []);

  const ready = validEmail(email) && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const problem = await sendCode(email);
    setBusy(false);
    if (problem) return setError(problem);
    router.push({ pathname: "/account/code", params: { email: email.trim().toLowerCase() } } as never);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (!backendEnabled) return <View style={styles.root} />;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + space(3) }]}>
        <Text style={[styles.title, { flex: 1 }]}>{t("account.signInTitle")}</Text>
        <Press scale="button" onPress={close} hitSlop={12} >
          <Text style={styles.close}>{t("common.close")}</Text>
        </Press>
      </View>

      <View style={styles.form}>
        <View style={{ marginBottom: space(6) }}>
          <Logo size={34} />
        </View>
        <Text style={styles.label}>{t("account.email")}</Text>
        <TextInput
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (error) setError(null);
          }}
          style={[styles.input, focused && styles.inputFocus, error ? styles.inputError : null]}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="go"
          onSubmitEditing={submit}
          selectionColor={colors.text}
          accessibilityLabel={t("account.email")}
        />
        <Text style={styles.error} numberOfLines={2}>
          {error ?? " "}
        </Text>
      </View>

      <View style={[styles.bar, { paddingBottom: insets.bottom + space(3) }]}>
        <Press scale="button"
          onPress={submit}
          disabled={!ready}
          
          baseColor={colors.accent}
          hoverColor="#E6E6E6"
          haptic="success"
          style={styles.cta}
        >
          <Text style={styles.ctaText}>{busy ? t("account.sending") : t("account.sendCode")}</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: space(4), gap: space(3) },
  title: { ...type.largeTitle },
  close: { color: colors.secondary, fontSize: fontSize.md, fontWeight: "600", paddingTop: space(1.5) },
  form: { paddingHorizontal: space(4), paddingTop: space(10) },
  label: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "600", marginBottom: space(2) },
  input: {
    height: 52,
    borderRadius: radius.lg,
    paddingHorizontal: space(4),
    backgroundColor: colors.elevated,
    color: colors.text,
    fontSize: fontSize.md,
    borderWidth: 1.5,
    borderColor: "transparent",
    // the browser's own focus outline would double the ring
    ...({ outlineStyle: "none" } as object),
  },
  inputFocus: { borderColor: colors.text },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: fontSize.small, marginTop: space(2), minHeight: 18 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space(4), paddingTop: space(3), backgroundColor: colors.bg },
  cta: { height: 52, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  ctaText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: "700" },
});
