import { AvatarCluster, ClusterPerson } from "@/components/explore/AvatarCluster";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatDistance } from "@/lib/proof";
import { formatTagLabel } from "@/lib/tagName";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Tag } from "lucide-react-native";
import React, { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface CardBusiness {
  id: string;
  name: string;
  avatar?: string | null;
  type?: (string | null)[] | null;
  location?: { latitude?: number | null; longitude?: number | null; address?: string | null } | null;
  tags?: { causeTagId: string; status?: string | null; tag: { id: string; name: string } }[] | null;
  checkins?: { id: string; createdAt: string; user?: ClusterPerson | null }[] | null;
}

export interface BusinessCardProps {
  business: CardBusiness;
  /** Distance from the viewer, if known. */
  meters?: number | null;
  style?: ViewStyle;
}

/**
 * A business as a soft rounded card: its main cause, name and distance on the
 * left, the people who support it clustered on the right.
 *
 * @example <BusinessCard business={b} meters={420} />
 */
export function BusinessCard({ business, meters, style }: BusinessCardProps) {
  const C = useColors();

  const people = useMemo(() => {
    const seen = new Map<string, ClusterPerson>();
    const newestFirst = [...(business.checkins ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const c of newestFirst) if (c.user && !seen.has(String(c.user.id))) seen.set(String(c.user.id), c.user);
    return [...seen.values()];
  }, [business.checkins]);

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
            <View style={[styles.kickerIcon, { backgroundColor: C.card2 }]}>
              <Tag size={10} color={C.txt} strokeWidth={2.4} />
            </View>
            <Text style={[styles.kicker, { color: C.txt2 }]} numberOfLines={1}>{kicker}</Text>
          </View>
        ) : null}
        <Text style={[styles.name, { color: C.txt }]} numberOfLines={2}>{business.name}</Text>
        <Text style={[styles.meta, { color: C.txt2 }]} numberOfLines={1}>
          {[meters != null ? formatDistance(meters) : null, support].filter(Boolean).join(" · ")}
        </Text>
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
  kickerIcon: { width: 18, height: 18, borderRadius: 5, alignItems: "center", justifyContent: "center" },
  kicker: { fontFamily: "Roobert-Medium", fontSize: 13, flexShrink: 1 },
  name: { fontFamily: "Roobert-Bold", fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  meta: { fontFamily: "Roobert-Regular", fontSize: 13 },
});
