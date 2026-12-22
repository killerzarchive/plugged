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
import { ArrowLeft, Check } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthPayload, SIGNUP_MUTATION } from "@/app/apollo/mutations/auth";
import { Wordmark } from "@/components/auth/Wordmark";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { useAuth } from "@/contexts/auth";
import { useColors } from "@/contexts/theme";
import { openLegal } from "@/lib/legal";

export default function SignupScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  const [signup, { loading, error }] = useMutation<{ signup: AuthPayload }>(SIGNUP_MUTATION, {
    onCompleted: async (data: { signup: AuthPayload }) => {
      if (data?.signup?.token) {
        await signIn(data.signup.token);
        router.replace("/(auth)/setup/moreinfo");
      }
    },
  });

  const canSubmit =
    !loading && firstName.trim().length > 0 && email.trim().length > 0 && password.trim().length > 0 && ageConfirmed;

  const submit = () => {
    if (!canSubmit) return;
    signup({
      variables: {
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim(),
      },
    }).catch(() => {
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

        <Text style={[styles.heading, { color: C.txt }]}>Create your <Text style={{ color: C.checkin }}>account</Text></Text>
        <Text style={[styles.sub, { color: C.txt2 }]}>Find and back local places that share your values.</Text>

        <View style={styles.nameRow}>
          <LabeledInput
          focusColor={C.checkin}
            label="First name"
            placeholder="First"
            value={firstName}
            onChangeText={setFirstName}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            containerStyle={styles.half}
          />
          <LabeledInput
          focusColor={C.checkin}
            label="Last name"
            placeholder="Last"
            value={lastName}
            onChangeText={setLastName}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            containerStyle={styles.half}
          />
        </View>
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
          placeholder="Create a password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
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

        <TouchableOpacity
          onPress={() => setAgeConfirmed((v) => !v)}
          activeOpacity={0.82}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: ageConfirmed }}
          style={styles.checkRow}
        >
          <View
            style={[
              styles.checkCircle,
              ageConfirmed ? { backgroundColor: C.checkin, borderColor: C.checkin } : { borderColor: C.border2 },
            ]}
          >
            {ageConfirmed ? <Check size={14} color={C.onCheckin} strokeWidth={3} /> : null}
          </View>
          <Text style={[styles.checkLabel, { color: C.txt }]}>I&apos;m 18 or older</Text>
        </TouchableOpacity>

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
            <Text style={[styles.primaryText, { color: C.onCheckin }]}>Create my account</Text>
          )}
        </TouchableOpacity>

        <Text style={[styles.legal, { color: C.txt3 }]}>
          By creating an account you agree to our{" "}
          <Text style={[styles.legalLink, { color: C.txt2 }]} onPress={() => openLegal("terms")} accessibilityRole="link">
            Terms
          </Text>{" "}
          and{" "}
          <Text style={[styles.legalLink, { color: C.txt2 }]} onPress={() => openLegal("privacy")} accessibilityRole="link">
            Privacy Policy
          </Text>
          .
        </Text>

        <View style={styles.switchRow}>
          <Text style={[styles.switchPrompt, { color: C.txt2 }]}>Already have an account?</Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/login")}
            activeOpacity={0.82}
            accessibilityRole="button"
            style={[styles.switchPill, { borderColor: C.checkin }]}
          >
            <Text style={[styles.switchText, { color: C.checkin }]}>Sign in</Text>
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
  heading: { fontFamily: "Roobert-Bold", fontSize: 32, letterSpacing: -1.2, marginTop: 28, marginHorizontal: 4 },
  sub: { fontFamily: "Roobert-Medium", fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 26, marginHorizontal: 4 },
  nameRow: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 4, marginTop: 2, marginBottom: 18 },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth * 3,
    alignItems: "center",
    justifyContent: "center",
  },
  checkLabel: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  showHide: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  errorBox: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  primaryBtn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginTop: 6 },
  primaryText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  dim: { opacity: 0.4 },
  legal: { fontFamily: "Roobert-Medium", fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 12, marginHorizontal: 20 },
  legalLink: { fontFamily: "Roobert-SemiBold", textDecorationLine: "underline" },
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
