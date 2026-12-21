import { AvatarCluster } from "@/components/explore/AvatarCluster";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatDistance } from "@/lib/proof";
import { Supporter, uniqueSupporters } from "@/lib/supporters";
import { RankPill } from "@/components/feed/SupportersRow";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { isVerified } from "@/lib/verified";
import { formatTagLabel } from "@/lib/tagName";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface CardBusiness {
  id: string;
  name: string;
  avatar?: string | null;
  type?: (string | null)[] | null;
  location?: { latitude?: number | null; longitude?: number | null; address?: string | null } | null;
  tags?: { causeTagId: string; status?: string | null; tag: { id: string; name: string } }[] | null;
  checkins?: { id: string; createdAt: string; user?: Supporter | null }[] | null;
  /** Owner claimed it (approved). One route to the verified badge. */
  claimed?: boolean | null;
}

export interface BusinessCardProps {
  business: CardBusiness;
  /** Distance from the viewer, if known. */
  meters?: number | null;
  /** Place on this week's board, if the business is on it. */
  rank?: number | null;
  style?: ViewStyle;
}

/**
 * A business as a soft rounded card: its main cause, name and distance on the
 * left, the people who support it clustered on the right.
 *
 * @example <BusinessCard business={b} meters={420} />
 */
export function BusinessCard({ business, meters, style, rank }: BusinessCardProps) {
  const C = useColors();

  const people = useMemo(() => uniqueSupporters(business.checkins), [business.checkins]);

  const cause = (business.tags ?? []).find((t) => t.status !== "DISPUTED");
  const kicker = cause ? formatTagLabel(cause.tag.name) : business.type?.find((t) => !!t?.trim());
  const support =
    people.length === 0 ? "Be the first to check in" : `${people.length} ${people.length === 1 ? "supporter" : "supporters"}`;

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/business/${business.id}`);
      }}
      activeOpacity={0.82}
      style={[styles.card, { backgroundColor: C.card }, style]}
    >
      <View style={styles.text}>
        {kicker ? (
          <View style={styles.kickerRow}>
            {/* Home's blue dot, as on the cause pill of proof posts */}
            <View style={[styles.kickerDot, { backgroundColor: C.checkin }]} />
            <Text style={[styles.kicker, { color: C.txt2 }]} numberOfLines={1}>{kicker}</Text>
          </View>
        ) : null}
        {/* The badge sits inline, right after the last word, even when the name wraps. */}
        <Text style={[styles.name, { color: C.txt }]} numberOfLines={2}>
          {business.name}
          {isVerified(business) ? (
            <Text>
              {" "}
              <VerifiedBadge business={business} size={16} style={styles.inlineBadge} />
            </Text>
          ) : null}
        </Text>
        <Text style={[styles.meta, { color: C.txt2 }]} numberOfLines={1}>
          {[meters != null ? formatDistance(meters) : null, support].filter(Boolean).join(" · ")}
        </Text>
        {rank ? <RankPill rank={rank} style={{ ...styles.rank, backgroundColor: C.card2 }} /> : null}
      </View>
      <AvatarCluster business={business} people={people} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 10,
    marginBottom: 8,
    minHeight: 136,
    paddingLeft: 22,
    paddingRight: 14,
    paddingVertical: 16,
    borderRadius: layout.cardRadiusLg,
  },
  text: { flex: 1, minWidth: 0, gap: 5 },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  kickerDot: { width: 7, height: 7, borderRadius: 4 },
  kicker: { fontFamily: "Roobert-Medium", fontSize: 13, flexShrink: 1 },
  inlineBadge: { transform: [{ translateY: 2 }] },
  name: { flexShrink: 1, fontFamily: "Roobert-Bold", fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  rank: { alignSelf: "flex-start", marginTop: 6 },
  meta: { fontFamily: "Roobert-Regular", fontSize: 13 },
});
