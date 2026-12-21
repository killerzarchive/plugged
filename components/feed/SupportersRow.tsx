import { Avatar } from "@/components/ui/Avatar";
import { useColors } from "@/contexts/theme";
import type { Supporter } from "@/lib/supporters";
import { Trophy } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";

export interface SupportersRowProps {
  /** Real people who checked in (never invented). */
  supporters: Supporter[];
  /** Place on this week's board, if the business is on it. */
  rank?: number | null;
  style?: ViewStyle;
}

export interface RankPillProps {
  rank: number;
  style?: ViewStyle;
}

const FACES = 3;

/**
 * "placed #3" with a trophy (filled for the top 3), for a business on this
 * week's board.
 *
 * @example <RankPill rank={3} />
 */
export function RankPill({ rank, style }: RankPillProps) {
  const C = useColors();
  return (
    <View
      style={[styles.rank, { backgroundColor: C.card }, style]}
      accessible
      accessibilityLabel={`Placed number ${rank} on this week's board`}
    >
      <Trophy size={14} color={C.txt} fill={rank <= 3 ? C.txt : "none"} strokeWidth={2.2} />
      <Text style={[styles.rankText, { color: C.txt }]}>placed #{rank}</Text>
    </View>
  );
}

/**
 * Up to three supporter faces with "N supporters" on the left and, when the
 * business is on the weekly board, "placed #N" on the right. Renders nothing
 * when there's neither. Used under proof posts and Explore's Recommended cards.
 *
 * @example <SupportersRow supporters={people} rank={3} />
 */
export function SupportersRow({ supporters, rank, style }: SupportersRowProps) {
  const C = useColors();
  if (supporters.length === 0 && !rank) return null;
  return (
    <View style={[styles.row, style]}>
      {supporters.length > 0 && (
        <View style={styles.left}>
          <View style={styles.faces}>
            {supporters.slice(0, FACES).map((p, i) => (
              <View
                key={p.id}
                style={[styles.face, i > 0 && styles.faceOverlap, { backgroundColor: C.bg, zIndex: FACES - i }]}
              >
                <Avatar uri={p.pfp} name={p.name} size={24} radius={12} />
              </View>
            ))}
          </View>
          <Text style={[styles.text, { color: C.txt }]}>
            {supporters.length} {supporters.length === 1 ? "supporter" : "supporters"}
          </Text>
        </View>
      )}
      {rank ? <RankPill rank={rank} style={styles.pushRight} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  left: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  faces: { flexDirection: "row" },
  face: { padding: 2, borderRadius: 14 },
  faceOverlap: { marginLeft: -10 },
  text: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  rank: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  rankText: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.2 },
  pushRight: { marginLeft: "auto" },
});
