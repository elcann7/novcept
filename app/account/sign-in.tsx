import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Press } from "../../src/ui/Press";
import { Text, TextInput } from "../../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MIN_PASSWORD, sendCode, signInWithPassword, signUpWithPassword, validEmail } from "../../src/backend/auth";
import { backendEnabled } from "../../src/backend/supabase";
import { Logo } from "../../src/ui/Logo";
import { useDesktop } from "../../src/ui/desktop/desktop";
import { colors, fontSize, radius, screenBg, space, type, whiteAlpha } from "../../src/ui/theme";
import { useT } from "../../src/i18n";

type Mode = "signin" | "signup" | "code";

const MODES: { id: Mode; label: string }[] = [
  { id: "signin", label: "Sign In" },
  { id: "signup", label: "Create Account" },
  { id: "code", label: "Email Code" },
];

const CTA: Record<Mode, string> = { signin: "Sign In", signup: "Create Account", code: "" };

// the optional account: email + password (sign in / create account) or the 6-digit email code.
// same Supabase project as Novcept PC, so one account works everywhere.
export default function SignInScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focus, setFocus] = useState<"email" | "password" | "name" | null>("email");

  useEffect(() => {
    if (!backendEnabled) router.back();
  }, []);

  const needsPassword = mode !== "code";
  const ready = validEmail(email) && (!needsPassword || password.length >= (mode === "signup" ? MIN_PASSWORD : 1)) && !busy;

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "code") {
        const problem = await sendCode(email);
        if (problem) return setError(problem);
        router.push({ pathname: "/account/code", params: { email: email.trim().toLowerCase() } } as never);
      } else if (mode === "signin") {
        const problem = await signInWithPassword(email, password);
        if (problem) return setError(problem);
        // the session is set; sync starts from the auth listener
        close();
      } else {
        const result = await signUpWithPassword(email, password, name);
        if (result.error) return setError(result.error);
        if (result.confirm) {
          setNotice("Account created. Confirm your email from the message we sent, then sign in.");
          setMode("signin");
          setPassword("");
        } else {
          close();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (!backendEnabled) return <View style={styles.root} />;

  const label = mode === "code" ? t("account.sendCode") : CTA[mode];
  const busyLabel = mode === "code" ? t("account.sending") : "Please wait";
  const inputStyle = (field: "email" | "password" | "name", hasError?: boolean) => [
    desktop ? styles.deskInput : styles.input,
    focus === field && (desktop ? styles.deskInputFocus : styles.inputFocus),
    hasError ? styles.inputError : null,
  ];
  const onType = (set: (v: string) => void) => (text: string) => {
    set(text);
    if (error) setError(null);
  };

  const switcher = (
    <View style={styles.switcher} accessibilityRole="tablist">
      {MODES.map((m) => {
        const on = m.id === mode;
        return (
          <Press
            key={m.id}
            scale="button"
            haptic="select"
            onPress={() => switchMode(m.id)}
            baseColor={on ? colors.text : "transparent"}
            hoverColor={on ? colors.text : whiteAlpha(0.08)}
            accessibilityState={{ selected: on }}
            style={styles.switchOpt}
          >
            <Text style={[styles.switchTxt, on && { color: colors.onAccent, fontWeight: "700" }]} numberOfLines={1}>
              {m.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );

  const fields = (
    <View style={{ gap: space(2) }}>
      {mode === "signup" ? (
        <View style={styles.field}>
          <Text style={styles.label}>Display name (optional)</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={colors.tertiary}
            style={inputStyle("name")}
            onFocus={() => setFocus("name")}
            onBlur={() => setFocus(null)}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            selectionColor={colors.text}
          />
        </View>
      ) : null}
      <View style={styles.field}>
        <Text style={styles.label}>{t("account.email")}</Text>
        <TextInput
          value={email}
          onChangeText={onType(setEmail)}
          placeholder="name@example.com"
          placeholderTextColor={colors.tertiary}
          style={inputStyle("email", Boolean(error) && !needsPassword)}
          onFocus={() => setFocus("email")}
          onBlur={() => setFocus(null)}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType={needsPassword ? "next" : "go"}
          onSubmitEditing={needsPassword ? undefined : submit}
          selectionColor={colors.text}
          accessibilityLabel={t("account.email")}
        />
      </View>
      {needsPassword ? (
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={onType(setPassword)}
            placeholder={mode === "signup" ? `At least ${MIN_PASSWORD} characters` : "Password"}
            placeholderTextColor={colors.tertiary}
            style={inputStyle("password", Boolean(error))}
            onFocus={() => setFocus("password")}
            onBlur={() => setFocus(null)}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            textContentType={mode === "signup" ? "newPassword" : "password"}
            returnKeyType="go"
            onSubmitEditing={submit}
            selectionColor={colors.text}
            accessibilityLabel="Password"
          />
        </View>
      ) : null}
      {mode === "code" ? <Text style={styles.hint}>We email you a 6-digit code. No password needed.</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <Text style={styles.error} numberOfLines={3}>
        {error ?? " "}
      </Text>
    </View>
  );

  if (desktop) {
    return (
      <View style={styles.deskRoot}>
        <View style={styles.deskCard}>
          <View style={styles.deskHead}>
            <View style={styles.logoBadge}>
              <Logo size={22} color={colors.white} />
            </View>
            <Press scale="button" onPress={close} baseColor={whiteAlpha(0.07)} hoverColor={whiteAlpha(0.14)} style={styles.deskClose}>
              <Text style={styles.deskCloseTxt}>✕</Text>
            </Press>
          </View>

          <Text style={styles.deskTitle}>{t("account.signInTitle")}</Text>
          <Text style={styles.deskSub}>Sync your playlists, liked songs, and listening stats across desktop and mobile.</Text>

          <View style={{ marginTop: 18, gap: 14 }}>
            {switcher}
            {fields}
          </View>

          <Press
            scale="button"
            onPress={submit}
            disabled={!ready}
            baseColor={ready ? colors.text : whiteAlpha(0.12)}
            hoverColor={ready ? "#e5e5e7" : whiteAlpha(0.12)}
            style={[styles.deskCta, !ready && { opacity: 0.55 }]}
          >
            <Text style={[styles.ctaText, { color: ready ? colors.onAccent : colors.secondary }]}>{busy ? busyLabel : label}</Text>
          </Press>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + space(3) }]}>
        <Text style={[styles.title, { flex: 1 }]}>{t("account.signInTitle")}</Text>
        <Press scale="button" onPress={close} hitSlop={12}>
          <Text style={styles.close}>{t("common.close")}</Text>
        </Press>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + space(24) }]}
      >
        <View style={{ marginBottom: space(5) }}>
          <Logo size={34} />
        </View>
        <View style={{ marginBottom: space(5) }}>{switcher}</View>
        {fields}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + space(3) }]}>
        <Press
          scale="button"
          onPress={submit}
          disabled={!ready}
          baseColor={colors.accent}
          hoverColor="#E6E6E6"
          haptic="success"
          style={[styles.cta, !ready && { opacity: 0.5 }]}
        >
          <Text style={styles.ctaText}>{busy ? busyLabel : label}</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  deskRoot: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  deskCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 20,
    padding: 28,
    backgroundColor: whiteAlpha(0.05),
    borderWidth: 1,
    borderColor: whiteAlpha(0.11),
    ...({ backdropFilter: "blur(24px)" } as object),
  },
  deskHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: whiteAlpha(0.08),
    borderWidth: 1,
    borderColor: whiteAlpha(0.12),
    alignItems: "center",
    justifyContent: "center",
  },
  deskClose: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  deskCloseTxt: { fontSize: 14, color: colors.secondary, fontWeight: "700" },
  deskTitle: { fontSize: 24, fontWeight: "800", letterSpacing: -0.6, color: colors.text },
  deskSub: { fontSize: 13, color: colors.secondary, lineHeight: 19, marginTop: 6 },
  deskInput: {
    height: 44,
    borderRadius: 11,
    paddingHorizontal: 14,
    backgroundColor: whiteAlpha(0.06),
    color: colors.text,
    fontSize: 14,
    borderWidth: 1,
    borderColor: whiteAlpha(0.12),
    ...({ outlineStyle: "none" } as object),
  },
  deskInputFocus: { borderColor: whiteAlpha(0.38), backgroundColor: whiteAlpha(0.09) },
  deskCta: {
    height: 44,
    borderRadius: 99,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },

  switcher: { flexDirection: "row", padding: 3, borderRadius: radius.md + 2, backgroundColor: whiteAlpha(0.065), gap: 3 },
  switchOpt: { flex: 1, height: 34, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  switchTxt: { fontSize: 12.5, fontWeight: "600", color: colors.secondary },
  field: { gap: 7 },
  hint: { color: colors.secondary, fontSize: fontSize.small, lineHeight: 18 },
  notice: { color: colors.text, fontSize: fontSize.small, lineHeight: 18 },

  top: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: space(4), gap: space(3) },
  title: { ...type.largeTitle },
  close: { color: colors.secondary, fontSize: fontSize.md, fontWeight: "600", paddingTop: space(1.5) },
  form: { paddingHorizontal: space(4), paddingTop: space(6) },
  label: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "600" },
  input: {
    height: 52,
    borderRadius: radius.lg,
    paddingHorizontal: space(4),
    backgroundColor: colors.elevated,
    color: colors.text,
    fontSize: fontSize.md,
    borderWidth: 1.5,
    borderColor: "transparent",
    ...({ outlineStyle: "none" } as object),
  },
  inputFocus: { borderColor: colors.text },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: fontSize.small, marginTop: 2, minHeight: 18 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space(4), paddingTop: space(3), backgroundColor: colors.bg },
  cta: { height: 52, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  ctaText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: "700" },
});
