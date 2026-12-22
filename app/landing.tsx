import React, { useEffect, useState } from "react";
import { StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import {
  Camera,
  Heart,
  Leaf,
  type LucideIcon,
  MapPin,
  Rainbow,
  Trophy,
  UserRound,
  Venus,
} from "lucide-react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Wordmark } from "@/components/auth/Wordmark";
import { useColors } from "@/contexts/theme";
import { openLegal } from "@/lib/legal";

type Item = { label: string; blue?: boolean } | { icon: LucideIcon; blue?: boolean };

const ROWS: Item[][] = [
  [
    { label: "#black owned", blue: true },
    { icon: UserRound },
    { label: "Check in with proof" },
    { icon: Camera, blue: true },
    { label: "#women owned" },
    { icon: Venus },
  ],
  [
    { label: "Find spots near you" },
    { icon: Leaf },
    { label: "#eco friendly", blue: true },
    { icon: MapPin },
    { label: "Climb the weekly board" },
  ],
  [
    { icon: Rainbow },
    { label: "#lgbtq+ owned" },
    { label: "Plug in a friend", blue: true },
    { icon: Heart },
    { label: "#local" },
    { icon: Trophy, blue: true },
  ],
];

const GAP = 8;
const PILL_H = 44;

export default function Landing() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: C.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar barStyle={C.statusBar} />
      <Wordmark size={22} style={styles.mark} />

      <View style={styles.middle}>
        <Text style={[styles.hero, { color: C.txt }]}>
          Back the places{"\n"}that share{"\n"}
          <Text style={{ color: C.checkin }}>your values</Text>
        </Text>
        <Text style={[styles.sub, { color: C.txt2 }]}>Check in with proof.{"\n"}Push them up your city&apos;s board.</Text>

        <View style={styles.rows}>
          {ROWS.map((items, i) => (
            <Marquee key={i} items={items} reverse={i % 2 === 1} duration={[26000, 30000, 24000][i]} />
          ))}
        </View>
      </View>

      <View style={styles.ctas}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => router.push("/(auth)/signup")}
          accessibilityRole="button"
          style={[styles.btn, { backgroundColor: C.checkin }]}
        >
          <Text style={[styles.btnText, { color: C.onCheckin }]}>Get started</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => router.push("/(auth)/login")}
          accessibilityRole="button"
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: C.txt }]}>I already have an account</Text>
        </TouchableOpacity>
        <Text style={[styles.terms, { color: C.txt3 }]}>
          By continuing you agree to our{" "}
          <Text style={[styles.termsLink, { color: C.txt2 }]} onPress={() => openLegal("terms")} accessibilityRole="link">
            Terms
          </Text>{" "}
          and{" "}
          <Text style={[styles.termsLink, { color: C.txt2 }]} onPress={() => openLegal("privacy")} accessibilityRole="link">
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
    </View>
  );
}

interface MarqueeProps {
  items: Item[];
  reverse?: boolean;
  duration: number;
}

/** A row of pills that slides sideways forever (still when Reduce Motion is on). */
function Marquee({ items, reverse = false, duration }: MarqueeProps) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (!width || reduceMotion) return;
    x.value = reverse ? -width : 0;
    x.value = withRepeat(withTiming(reverse ? 0 : -width, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(x);
  }, [width, reverse, duration, reduceMotion, x]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={styles.marquee} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.track, reverse && styles.trackReverse, slide]}>
        <View style={styles.copy} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {items.map((item, i) => <Pill key={i} item={item} />)}
        </View>
        <View style={styles.copy}>
          {items.map((item, i) => <Pill key={i} item={item} />)}
        </View>
      </Animated.View>
    </View>
  );
}

function Pill({ item }: { item: Item }) {
  const C = useColors();
  const look = item.blue
    ? { backgroundColor: C.checkin, borderColor: C.checkin }
    : { borderColor: C.border2 };
  const ink = item.blue ? C.onCheckin : C.txt;
  if ("icon" in item) {
    const Icon = item.icon;
    return (
      <View style={[styles.circle, look]}>
        <Icon size={18} color={ink} strokeWidth={2.2} />
      </View>
    );
  }
  return (
    <View style={[styles.pill, look]}>
      <Text style={[styles.pillText, { color: ink }]}>{item.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  mark: { alignSelf: "center" },
  middle: { flex: 1, justifyContent: "center" },
  hero: {
    fontFamily: "Roobert-Bold",
    fontSize: 44,
    lineHeight: 47,
    letterSpacing: -1.8,
    textAlign: "center",
    paddingHorizontal: 18,
  },
  sub: { fontFamily: "Roobert-Medium", fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 14, paddingHorizontal: 28 },
  rows: { gap: 10, marginTop: 34 },
  marquee: { overflow: "hidden" },
  track: { flexDirection: "row", alignSelf: "flex-start" },
  trackReverse: { marginLeft: -40 },
  copy: { flexDirection: "row", gap: GAP, paddingRight: GAP },
  pill: {
    height: PILL_H,
    paddingHorizontal: 18,
    borderRadius: PILL_H / 2,
    borderWidth: StyleSheet.hairlineWidth * 3,
    borderStyle: "dashed",
    justifyContent: "center",
  },
  pillText: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.2 },
  circle: {
    width: PILL_H,
    height: PILL_H,
    borderRadius: PILL_H / 2,
    borderWidth: StyleSheet.hairlineWidth * 3,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  ctas: { paddingHorizontal: 14, gap: 4 },
  btn: { height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  linkBtn: { height: 48, alignItems: "center", justifyContent: "center" },
  linkText: { fontFamily: "Roobert-SemiBold", fontSize: 15 },
  terms: { fontFamily: "Roobert-Medium", fontSize: 12, lineHeight: 17, textAlign: "center" },
  termsLink: { fontFamily: "Roobert-SemiBold", textDecorationLine: "underline" },
});
