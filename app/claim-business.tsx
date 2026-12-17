import { SUBMIT_CLAIM } from "@/app/apollo/mutations/app";
import { useColors } from "@/contexts/theme";
import { type Palette, useThemedStyles } from "@/hooks/useThemedStyles";
import { gql } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BLUE = "#0A84FF";

const CLAIM_STATUS_QUERY = gql`
  query ClaimStatus($businessId: Int!) {
    business(businessId: $businessId) {
      id
      name
      claimed
    }
    me {
      id
      claims {
        id
        businessId
        status
        verifyEmail
        verifyPhone
        proofNote
        createdAt
        reviewedAt
      }
    }
  }
`;

interface Claim {
  id: string;
  businessId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  verifyEmail?: string;
  verifyPhone?: string;
  proofNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export default function ClaimBusinessScreen() {
  const C = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  const numId = businessId ? parseInt(businessId, 10) : 0;

  const [verifyEmail, setVerifyEmail] = useState("");
  const [verifyPhone, setVerifyPhone] = useState("");
  const [proofNote, setProofNote] = useState("");

  const { data, loading, refetch } = useQuery<{
    business: { id: string; name: string; claimed: boolean };
    me: { id: string; claims: Claim[] };
  }>(CLAIM_STATUS_QUERY, { variables: { businessId: numId }, skip: !numId });

  const [submitClaim, { loading: submitting, error }] = useMutation(SUBMIT_CLAIM);

  const business = data?.business;
  const existingClaim = data?.me?.claims?.find((c) => String(c.businessId) === String(businessId));

  const canSubmit = !submitting && (verifyEmail.trim() || verifyPhone.trim());

  const handleSubmit = async () => {
    if (!canSubmit || !numId) return;
    Haptics.selectionAsync();
    try {
      await submitClaim({
        variables: {
          businessId: numId,
          verifyEmail: verifyEmail.trim() || undefined,
          verifyPhone: verifyPhone.trim() || undefined,
          proofNote: proofNote.trim() || undefined,
        },
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refetch();
    } catch {}
  };

  if (loading && !data) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle={C.statusBar} />

      <View style={[styles.navBar, { marginTop: insets.top }]}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.82} style={styles.navBack}>
          <ArrowLeft size={18} color={C.txt} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.navTitle} numberOfLines={1}>Claim business</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <View style={styles.iconBadge}>
          <ShieldCheck size={28} color={BLUE} strokeWidth={1.8} />
        </View>

        <Text style={styles.heading}>{business?.name ?? "This business"}</Text>

        {business?.claimed ? (
          <View style={styles.statusCard}>
            <CheckCircle2 size={20} color={C.success} strokeWidth={2} />
            <Text style={styles.statusTitle}>Already claimed</Text>
            <Text style={styles.statusBody}>This business has already been claimed by its owner.</Text>
          </View>
        ) : existingClaim ? (
          <ClaimStatusView claim={existingClaim} />
        ) : (
          <>
            <Text style={styles.subheading}>
              Verify you're the owner using the email or phone number listed on this business's profile. We'll auto-approve if it matches — otherwise our team will review it.
            </Text>

            <View style={{ marginTop: 24 }}>
              <Text style={styles.label}>Business email</Text>
              <TextInput
                value={verifyEmail}
                onChangeText={setVerifyEmail}
                placeholder="you@business.com"
                placeholderTextColor={C.txt3}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
            </View>

            <View style={{ marginTop: 14 }}>
              <Text style={styles.label}>Business phone</Text>
              <TextInput
                value={verifyPhone}
                onChangeText={setVerifyPhone}
                placeholder="555-123-4567"
                placeholderTextColor={C.txt3}
                keyboardType="phone-pad"
                style={styles.input}
              />
            </View>

            <View style={{ marginTop: 14 }}>
              <Text style={styles.label}>Additional proof (optional)</Text>
              <TextInput
                value={proofNote}
                onChangeText={setProofNote}
                placeholder="Link to a website, business license, etc."
                placeholderTextColor={C.txt3}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={[styles.input, { minHeight: 84 }]}
              />
            </View>

            {error ? <Text style={styles.errorText}>{error.message}</Text> : null}

            <TouchableOpacity
              onPress={handleSubmit}
              disabled={!canSubmit}
              activeOpacity={0.85}
              style={[styles.submitBtn, !canSubmit && { opacity: 0.4 }]}
            >
              {submitting ? <ActivityIndicator color={C.accentInv} /> : <Text style={styles.submitText}>Submit claim</Text>}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ClaimStatusView({ claim }: { claim: Claim }) {
  const C = useColors();
  const styles = useThemedStyles(makeStyles);
  if (claim.status === "APPROVED") {
    return (
      <View style={styles.statusCard}>
        <CheckCircle2 size={20} color={C.success} strokeWidth={2} />
        <Text style={styles.statusTitle}>Claim approved</Text>
        <Text style={styles.statusBody}>You're now the verified owner of this business.</Text>
      </View>
    );
  }
  if (claim.status === "REJECTED") {
    return (
      <View style={styles.statusCard}>
        <XCircle size={20} color={C.danger} strokeWidth={2} />
        <Text style={styles.statusTitle}>Claim rejected</Text>
        <Text style={styles.statusBody}>
          We couldn't verify your ownership. Reach out to support if you believe this is a mistake.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.statusCard}>
      <Clock size={20} color={BLUE} strokeWidth={2} />
      <Text style={styles.statusTitle}>Pending review</Text>
      <Text style={styles.statusBody}>
        We couldn't auto-verify your contact info. Our team is reviewing your claim and will follow up soon.
      </Text>
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  navBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingBottom: 12,
  },
  navBack: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center",
  },
  navTitle: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 16, flex: 1, textAlign: "center", marginHorizontal: 10 },
  iconBadge: {
    alignSelf: "center", width: 56, height: 56, borderRadius: 28,
    backgroundColor: "rgba(10,132,255,0.12)", alignItems: "center", justifyContent: "center",
    marginTop: 12, marginBottom: 14,
  },
  heading: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 20, textAlign: "center", letterSpacing: -0.4 },
  subheading: {
    color: C.txt2, fontFamily: "Roobert-Regular", fontSize: 13,
    lineHeight: 19, textAlign: "center", marginTop: 10, paddingHorizontal: 8,
  },
  label: { color: C.txt3, fontFamily: "Roobert-SemiBold", fontSize: 11, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 },
  input: {
    height: 48, borderRadius: 14, backgroundColor: C.input,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.inputBorder,
    color: C.txt, fontFamily: "Roobert-Regular", fontSize: 14, paddingHorizontal: 14,
  },
  errorText: { color: C.danger, fontFamily: "Roobert-Medium", fontSize: 12, marginTop: 12, textAlign: "center" },
  submitBtn: {
    height: 52, borderRadius: 16, backgroundColor: C.accent,
    alignItems: "center", justifyContent: "center", marginTop: 24,
  },
  submitText: { color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 15 },
  statusCard: {
    marginTop: 20, backgroundColor: C.card, borderRadius: 20, padding: 20,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    alignItems: "center", gap: 8,
  },
  statusTitle: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 15 },
  statusBody: { color: C.txt2, fontFamily: "Roobert-Regular", fontSize: 13, lineHeight: 19, textAlign: "center" },
});
