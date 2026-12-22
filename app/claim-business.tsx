import { SUBMIT_CLAIM } from "@/app/apollo/mutations/app";
import { Avatar } from "@/components/ui/Avatar";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { gql } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, Clock, X } from "lucide-react-native";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";


const CLAIM_STATUS_QUERY = gql`
  query ClaimStatus($businessId: Int!) {
    business(businessId: $businessId) {
      id
      name
      avatar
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
  const insets = useSafeAreaInsets();
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  const numId = businessId ? parseInt(businessId, 10) : 0;

  const [verifyEmail, setVerifyEmail] = useState("");
  const [verifyPhone, setVerifyPhone] = useState("");
  const [proofNote, setProofNote] = useState("");

  const { data, loading, refetch } = useQuery<{
    business: { id: string; name: string; avatar?: string | null; claimed: boolean };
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
      <View style={[styles.screen, styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: C.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle={C.statusBar} />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: C.txt }]}>claim</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        <View style={styles.circleSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        <View style={styles.hero}>
          <View style={[styles.avatarRing, { borderColor: C.border }]}>
            <Avatar
              uri={business?.avatar}
              name={business?.name}
              size={AVATAR}
              radius={AVATAR / 2}
              color={getAvatarColor(String(business?.id ?? businessId))}
            />
          </View>
          <Text style={[styles.name, { color: C.txt }]} numberOfLines={2}>{business?.name ?? "This business"}</Text>
          <Text style={[styles.ask, { color: C.txt2 }]}>Is this your business?</Text>
        </View>

        {business?.claimed ? (
          <StatusBox kind="done" title="Already claimed" body="The owner has already claimed this business." />
        ) : existingClaim ? (
          <ClaimStatusView claim={existingClaim} />
        ) : (
          <>
            <Text style={[styles.intro, { color: C.txt2 }]}>
              Use the email or phone number listed for this business. If it matches, you&apos;re approved straight away. If not, we&apos;ll review it.
            </Text>

            <View style={styles.sectionRow}>
              <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
              <Text style={[styles.sectionTitle, { color: C.txt }]}>Verify it&apos;s you</Text>
            </View>

            <LabeledInput
              label="Business email"
              value={verifyEmail}
              onChangeText={setVerifyEmail}
              placeholder="you@business.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <LabeledInput
              label="Business phone"
              value={verifyPhone}
              onChangeText={setVerifyPhone}
              placeholder="555-123-4567"
              keyboardType="phone-pad"
            />
            <LabeledInput
              label="Anything else (optional)"
              value={proofNote}
              onChangeText={setProofNote}
              placeholder="A website, business license, etc."
              multiline
            />

            {error ? <Text style={[styles.errorText, { color: C.danger }]}>{error.message}</Text> : null}

            <TouchableOpacity
              onPress={handleSubmit}
              disabled={!canSubmit}
              activeOpacity={0.82}
              accessibilityRole="button"
              style={[styles.submitBtn, { backgroundColor: C.accent }, !canSubmit && styles.dim]}
            >
              {submitting ? (
                <ActivityIndicator color={C.accentInv} />
              ) : (
                <Text style={[styles.submitText, { color: C.accentInv }]}>Submit claim</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ClaimStatusView({ claim }: { claim: Claim }) {
  if (claim.status === "APPROVED") {
    return <StatusBox kind="done" title="Claim approved" body="You're now the verified owner of this business." />;
  }
  if (claim.status === "REJECTED") {
    return (
      <StatusBox
        kind="rejected"
        title="Claim not approved"
        body="We couldn't confirm you own this business. Contact support if you think that's a mistake."
      />
    );
  }
  return (
    <StatusBox
      kind="pending"
      title="Under review"
      body="Your contact details didn't match the listing, so we're checking your claim and will get back to you soon."
    />
  );
}

interface StatusBoxProps {
  kind: "done" | "pending" | "rejected";
  title: string;
  body: string;
}

function StatusBox({ kind, title, body }: StatusBoxProps) {
  const C = useColors();
  const tint = kind === "rejected" ? C.danger : C.txt;
  return (
    <View style={[styles.statusBox, { borderColor: kind === "rejected" ? C.danger : C.border }]}>
      <View style={[styles.statusIcon, kind === "done" ? { backgroundColor: C.accent } : { borderColor: tint, borderWidth: StyleSheet.hairlineWidth * 2 }]}>
        {kind === "done" ? (
          <Check size={18} color={C.accentInv} strokeWidth={2.6} />
        ) : kind === "pending" ? (
          <Clock size={18} color={tint} strokeWidth={2.2} />
        ) : (
          <X size={18} color={tint} strokeWidth={2.6} />
        )}
      </View>
      <View style={styles.statusCopy}>
        <Text style={[styles.statusTitle, { color: C.txt }]}>{title}</Text>
        <Text style={[styles.statusBody, { color: C.txt2 }]}>{body}</Text>
      </View>
    </View>
  );
}

const AVATAR = 96;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  circleSpacer: { width: 40 },
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  scroll: { paddingHorizontal: 14 },
  hero: { alignItems: "center", paddingTop: 14 },
  avatarRing: { padding: 4, borderRadius: AVATAR / 2 + 7, borderWidth: 3 },
  name: { fontFamily: "Roobert-Bold", fontSize: 24, letterSpacing: -0.8, textAlign: "center", marginTop: 12 },
  ask: { fontFamily: "Roobert-SemiBold", fontSize: 14, marginTop: 4 },
  intro: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 14, marginHorizontal: 12 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 4, marginTop: 24, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13, textAlign: "center", marginTop: 4 },
  submitBtn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginTop: 16 },
  submitText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  dim: { opacity: 0.4 },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 24,
    padding: 16,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  statusIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  statusCopy: { flex: 1, gap: 3 },
  statusTitle: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  statusBody: { fontFamily: "Roobert-Medium", fontSize: 13, lineHeight: 18 },
});
