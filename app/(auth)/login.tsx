import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useMutation } from "@apollo/client/react";
import { ArrowLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthPayload, LOGIN_MUTATION } from "@/app/apollo/mutations/auth";
import { Wordmark } from "@/components/auth/Wordmark";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { useAuth } from "@/contexts/auth";
import { useColors } from "@/contexts/theme";

export default function LoginScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [login, { loading, error }] = useMutation<{ login: AuthPayload }>(LOGIN_MUTATION, {
    onCompleted: async (data: { login: AuthPayload }) => {
      if (data?.login?.token) {
        await signIn(data.login.token);
        router.replace("/(tabs)/feed");
      }
    },
  });

  const canSubmit = !loading && email.trim().length > 0 && password.trim().length > 0;

  const submit = () => {
    if (!canSubmit) return;
    login({ variables: { email: email.trim().toLowerCase(), password: password.trim() } }).catch(() => {
      // The error shows under the form through `error`.
    });
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: C.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar barStyle={C.statusBar} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          {router.canGoBack() ? (
            <TouchableOpacity
              onPress={() => router.back()}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={[styles.circleBtn, { borderColor: C.border }]}
            >
              <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
            </TouchableOpacity>
          ) : null}
          <Wordmark />
        </View>

        <Text style={[styles.heading, { color: C.txt }]}>Welcome <Text style={{ color: C.checkin }}>back</Text></Text>
        <Text style={[styles.sub, { color: C.txt2 }]}>Sign in to keep checking in and backing the places you love.</Text>

        <LabeledInput
          focusColor={C.checkin}
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
        />
        <LabeledInput
          focusColor={C.checkin}
          label="Password"
          placeholder="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          right={
            <TouchableOpacity
              onPress={() => setShowPassword((v) => !v)}
              activeOpacity={0.82}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
            >
              <Text style={[styles.showHide, { color: C.checkin }]}>{showPassword ? "Hide" : "Show"}</Text>
            </TouchableOpacity>
          }
        />

        {error ? (
          <View style={[styles.errorBox, { borderColor: C.danger }]}>
            <Text style={[styles.errorText, { color: C.danger }]}>{error.message}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={submit}
          disabled={!canSubmit}
          accessibilityRole="button"
          style={[styles.primaryBtn, { backgroundColor: C.checkin }, !canSubmit && styles.dim]}
        >
          {loading ? (
            <ActivityIndicator color={C.onCheckin} />
          ) : (
            <Text style={[styles.primaryText, { color: C.onCheckin }]}>Sign in</Text>
          )}
        </TouchableOpacity>

        <View style={styles.switchRow}>
          <Text style={[styles.switchPrompt, { color: C.txt2 }]}>New to Plugged?</Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/signup")}
            activeOpacity={0.82}
            accessibilityRole="button"
            style={[styles.switchPill, { borderColor: C.checkin }]}
          >
            <Text style={[styles.switchText, { color: C.checkin }]}>Create an account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 14 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { fontFamily: "Roobert-Bold", fontSize: 32, letterSpacing: -1.2, marginTop: 36, marginHorizontal: 4 },
  sub: { fontFamily: "Roobert-Medium", fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 26, marginHorizontal: 4 },
  showHide: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  errorBox: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  primaryBtn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginTop: 6 },
  primaryText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  dim: { opacity: 0.4 },
  switchRow: { alignItems: "center", gap: 10, marginTop: 28 },
  switchPrompt: { fontFamily: "Roobert-Medium", fontSize: 14 },
  switchPill: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 3,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  switchText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
});
