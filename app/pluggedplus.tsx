import { useColors } from "@/contexts/theme";
import { layout } from "@/constants/layout";
import {
  PLUS_PRICING,
  PURCHASES_AVAILABLE,
  purchasePlus,
  restorePurchases,
  type PlusPlan,
} from "@/lib/revenuecat";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Award, Bell, EyeOff, Trophy, X, Zap } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const FEATURES: { Icon: LucideIcon; title: string; sub: string }[] = [
  { Icon: Zap, title: "Early alerts", sub: "Know when a spot is trending before everyone else" },
  { Icon: EyeOff, title: "Incognito mode", sub: "Check in without showing up on friends' maps" },
  { Icon: Award, title: "Exclusive badges", sub: "Members-only badge drops every month" },
  { Icon: Trophy, title: "Crew leaderboard", sub: "Private rankings with the people you follow" },
  { Icon: Bell, title: "Priority alerts", sub: "Instant pushes when friends check in" },
];

export default function PluggedPlusScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<PlusPlan>("annual");
  const [busy, setBusy] = useState(false);

  const pricing = PLUS_PRICING[plan];

  async function handlePurchase() {
    Haptics.selectionAsync();
    if (!PURCHASES_AVAILABLE) {
      Alert.alert("Coming soon", "Plugged+ subscriptions aren't available in this build yet.");
      return;
    }
    setBusy(true);
    try {
      const ok = await purchasePlus(plan);
      if (ok) router.back();
    } catch {
      Alert.alert("Purchase failed", "Something went wrong. You weren't charged.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    Haptics.selectionAsync();
    try {
      const ok = await restorePurchases();
      Alert.alert(ok ? "Restored" : "Nothing to restore", ok ? "Plugged+ is active." : "No previous purchase found.");
    } catch {
      Alert.alert("Restore failed", "Please try again.");
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.closeBtn, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <X size={16} color={C.txt} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
      >
        <View style={[styles.eyebrow, { backgroundColor: C.card, borderColor: C.border }]}>
          <View style={[styles.eyebrowDot, { backgroundColor: C.txt }]} />
          <Text style={[styles.eyebrowText, { color: C.txt }]}>UPGRADE</Text>
        </View>

        <Text style={[styles.title, { color: C.txt }]}>
          plugged<Text style={{ color: C.txt3 }}>+</Text>
        </Text>
        <Text style={[styles.subtitle, { color: C.txt3 }]}>
          More from every place you support.
        </Text>

        <View style={styles.features}>
          {FEATURES.map(({ Icon, title, sub }, i) => (
            <View
              key={title}
              style={[
                styles.featureRow,
                { borderBottomColor: C.border },
                i === FEATURES.length - 1 && styles.featureRowLast,
              ]}
            >
              <View style={[styles.featureIcon, { backgroundColor: C.card2, borderColor: C.border }]}>
                <Icon size={14} color={C.txt} strokeWidth={1.8} />
              </View>
              <View style={styles.featureBody}>
                <Text style={[styles.featureTitle, { color: C.txt }]}>{title}</Text>
                <Text style={[styles.featureSub, { color: C.txt3 }]}>{sub}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.segment, { backgroundColor: C.card, borderColor: C.border }]}>
          {(["monthly", "annual"] as const).map((p) => {
            const active = plan === p;
            return (
              <TouchableOpacity
                key={p}
                onPress={() => {
                  Haptics.selectionAsync();
                  setPlan(p);
                }}
                activeOpacity={0.82}
                style={[styles.segmentItem, active && { backgroundColor: C.accent }]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? C.accentInv : C.txt3 },
                    active && styles.segmentTextActive,
                  ]}
                >
                  {p === "monthly" ? "Monthly" : "Annual"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.priceRow}>
          <Text style={[styles.price, { color: C.txt }]}>{pricing.price}</Text>
          <Text style={[styles.per, { color: C.txt3 }]}>{pricing.per}</Text>
        </View>
        <Text style={[styles.priceNote, { color: C.txt3 }]}>
          {pricing.note ?? "Cancel anytime"}
        </Text>

        <TouchableOpacity
          onPress={handlePurchase}
          disabled={busy}
          activeOpacity={0.82}
          style={[styles.cta, { backgroundColor: C.accent }]}
        >
          {busy ? (
            <ActivityIndicator color={C.accentInv} />
          ) : (
            <Text style={[styles.ctaText, { color: C.accentInv }]}>Get Plugged+</Text>
          )}
        </TouchableOpacity>

        <View style={styles.footer}>
          <TouchableOpacity onPress={handleRestore} activeOpacity={0.82}>
            <Text style={[styles.footerText, { color: C.txt3 }]}>Restore</Text>
          </TouchableOpacity>
          <Text style={[styles.footerText, { color: C.txt4 }]}>·</Text>
          <Text style={[styles.footerText, { color: C.txt3 }]}>Terms</Text>
          <Text style={[styles.footerText, { color: C.txt4 }]}>·</Text>
          <Text style={[styles.footerText, { color: C.txt3 }]}>Privacy</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    paddingHorizontal: layout.screenPadding,
    alignItems: "flex-end",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 8,
  },
  eyebrow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: layout.borderWidth,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  eyebrowDot: { width: 5, height: 5, borderRadius: 3 },
  eyebrowText: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 10,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: "Roobert-Bold",
    fontSize: 34,
    letterSpacing: -1.2,
    marginTop: 14,
  },
  subtitle: {
    fontFamily: "Roobert-Regular",
    fontSize: 14,
    marginTop: 4,
  },
  features: { marginTop: 22 },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: layout.borderWidth,
  },
  featureRowLast: { borderBottomWidth: 0 },
  featureIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  featureBody: { flex: 1 },
  featureTitle: { fontFamily: "Roobert-Medium", fontSize: 13 },
  featureSub: { fontFamily: "Roobert-Regular", fontSize: 11, marginTop: 1 },
  segment: {
    flexDirection: "row",
    borderWidth: layout.borderWidth,
    borderRadius: 10,
    padding: 3,
    marginTop: 24,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 7,
    paddingVertical: 8,
    alignItems: "center",
  },
  segmentText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  segmentTextActive: { fontFamily: "Roobert-SemiBold" },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    marginTop: 20,
  },
  price: { fontFamily: "Roobert-Bold", fontSize: 40, letterSpacing: -1.5 },
  per: { fontFamily: "Roobert-Regular", fontSize: 14 },
  priceNote: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  cta: {
    height: layout.btnHeight,
    borderRadius: layout.btnRadius,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  ctaText: { fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.3 },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
  },
  footerText: { fontFamily: "Roobert-Regular", fontSize: 11 },
});
