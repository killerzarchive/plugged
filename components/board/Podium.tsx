import { Avatar } from "@/components/ui/Avatar";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Crown } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface PodiumEntry {
  periodPoints: number;
  business: { id: string | number; name: string; avatar?: string | null };
}

export interface PodiumProps {
  /** The board's first three, in order (fewer is fine). */
  top: PodiumEntry[];
  style?: ViewStyle;
}

const FIRST = 96;
const OTHER = 66;
const GAP = 3;

/**
 * The week's top three: first in the middle, raised and crowned, second on the
 * left, third on the right. First has the blue ring and badge and a gold crown; second and
 * third are white; first's points sit in an
 * outlined pill with a blue dot, and every points label is white.
 *
 * @example <Podium top={entries.slice(0, 3)} />
 */
export function Podium({ top, style }: PodiumProps) {
  if (top.length === 0) return null;
  // Second, first, third, left to right.
  const order = [top[1], top[0], top[2]];
  return (
    <View style={[styles.row, style]}>
      {order.map((entry, i) => {
        const rank = i === 1 ? 1 : i === 0 ? 2 : 3;
        return entry ? <Place key={String(entry.business.id)} entry={entry} rank={rank} /> : <View key={rank} style={styles.col} />;
      })}
    </View>
  );
}

function Place({ entry, rank }: { entry: PodiumEntry; rank: number }) {
  const C = useColors();
  const first = rank === 1;
  const size = first ? FIRST : OTHER;
  // Blue marks first place only (ring, badge, the dot in its pill). Second and third are
  // white like every other place number on the Board, so #1 is what you see first.
  const color = first ? C.checkin : C.accent;
  const { business } = entry;

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/business/${business.id}`);
      }}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`Number ${rank}, ${business.name}, ${entry.periodPoints} points this week`}
      style={[styles.col, first ? styles.colFirst : styles.lower]}
    >
      {first ? <Crown size={26} color={C.gold} fill={C.gold} strokeWidth={1.5} style={styles.crown} /> : null}
      <View style={[styles.ring, { borderColor: color, borderRadius: size / 2 + GAP * 2 }]}>
        <Avatar
          uri={business.avatar}
          name={business.name}
          size={size}
          radius={size / 2}
          color={getAvatarColor(String(business.id))}
        />
        {/* Second and third: their points float on the top of the picture, no dot. */}
        {!first ? (
          <View style={styles.hover} pointerEvents="none">
            <View style={[styles.hoverPill, { backgroundColor: C.bg, borderColor: C.border }]}>
              <Text style={[styles.hoverText, { color: C.txt }]} numberOfLines={1}>
                {entry.periodPoints.toLocaleString()} points
              </Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={[styles.badge, { backgroundColor: color, borderColor: C.bg }]}>
        <Text style={[styles.badgeText, { color: first ? C.txt : C.accentInv }]}>{rank}</Text>
      </View>
      <Text style={[first ? styles.nameFirst : styles.name, { color: C.txt }]} numberOfLines={2}>
        {business.name}
      </Text>
      {first ? (
        // Outlined, with Home's blue dot before the white text.
        <View style={[styles.pill, { borderColor: C.border }]}>
          <View style={[styles.pillDot, { backgroundColor: color }]} />
          <Text style={[styles.pillText, { color: C.txt }]}>{entry.periodPoints.toLocaleString()} points</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 10 },
  col: { flex: 1, alignItems: "center" },
  // First gets more room for its bigger name.
  colFirst: { flex: 1.5 },
  // Second and third sit lower than first, like a podium.
  lower: { marginTop: 46 },
  crown: { marginBottom: 2 },
  ring: { borderWidth: 2.5, padding: GAP },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 3,
    marginTop: -16,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: "Roobert-Bold", fontSize: 13 },
  nameFirst: {
    fontFamily: "Roobert-Bold",
    fontSize: 18,
    letterSpacing: -0.5,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 4,
  },
  name: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 14,
    letterSpacing: -0.3,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 4,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
  // Centred over the top edge of the picture, overlapping it.
  hover: { position: "absolute", top: -9, left: -20, right: -20, alignItems: "center" },
  hoverPill: {
    flexDirection: "row",
    alignItems: "center",
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  hoverText: { fontFamily: "Roobert-SemiBold", fontSize: 10.5, letterSpacing: -0.1 },
});
