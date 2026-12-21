import type { CardBusiness } from "@/components/explore/BusinessCard";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { formatDistance } from "@/lib/proof";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Heart, Star, Trophy } from "lucide-react-native";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export type FeatureBadge = "top" | "causes";

export interface FeatureCardProps {
  business: CardBusiness;
  /** 1-5, shown when above 0. */
  rating?: number | null;
  meters: number | null;
  checkinsThisWeek: number;
  badge?: FeatureBadge | null;
  width: number;
  style?: ViewStyle;
}

const BADGES: Record<FeatureBadge, { label: string; Icon: typeof Trophy }> = {
  top: { label: "Top this week", Icon: Trophy },
  causes: { label: "Your causes", Icon: Heart },
};

/**
 * A big card for the "Recommended" row on Explore: the business's avatar (or its
 * initial on a colour of its own) with a badge,
 * then name and rating, address, and category with this week's check-ins.
 *
 * @example <FeatureCard business={b} rating={4} meters={120} checkinsThisWeek={3} badge="top" width={280} />
 */
export function FeatureCard({ business, rating, meters, checkinsThisWeek, badge, width, style }: FeatureCardProps) {
  const C = useColors();
  const type = (business.type ?? []).find((t) => !!t?.trim());
  const details = [
    type,
    checkinsThisWeek > 0 ? `${checkinsThisWeek} check-in${checkinsThisWeek === 1 ? "" : "s"} this week` : null,
  ].filter(Boolean);
  const place = [meters != null ? formatDistance(meters) : null, business.location?.address].filter(Boolean).join(" · ");
  const b = badge ? BADGES[badge] : null;

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/business/${business.id}`);
      }}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={[business.name, b?.label].filter(Boolean).join(", ")}
      style={[{ width }, style]}
    >
      <View style={[styles.photo, { backgroundColor: business.avatar ? C.card : getAvatarColor(String(business.id)) }]}>
        {business.avatar ? (
          <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <Text style={[styles.initial, { color: C.accentInv }]}>{business.name.trim()[0]?.toUpperCase() ?? "?"}</Text>
        )}
        {b ? (
          <View style={[styles.badge, { backgroundColor: C.accent }]}>
            <b.Icon size={13} color={C.accentInv} fill={C.accentInv} strokeWidth={2} />
            <Text style={[styles.badgeText, { color: C.accentInv }]}>{b.label}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.titleRow}>
        <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
        {rating && rating > 0 ? (
          <View style={styles.rating} accessibilityLabel={`Rated ${rating} out of 5`}>
            <Star size={14} color={C.txt} fill={C.txt} strokeWidth={0} />
            <Text style={[styles.ratingText, { color: C.txt }]}>{rating.toFixed(1)}</Text>
          </View>
        ) : null}
      </View>
      {place ? <Text style={[styles.sub, { color: C.txt2 }]} numberOfLines={1}>{place}</Text> : null}
      {details.length ? (
        <Text style={[styles.sub, { color: C.txt3 }]} numberOfLines={1}>{details.join(" · ")}</Text>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  photo: {
    height: 176,
    borderRadius: layout.photoRadius,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: "Roobert-Bold", fontSize: 72, letterSpacing: -2 },
  badge: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 15,
  },
  badgeText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  name: { flex: 1, fontFamily: "Roobert-Bold", fontSize: 17, letterSpacing: -0.4 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4 },
  ratingText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  sub: { fontFamily: "Roobert-Regular", fontSize: 13, marginTop: 3 },
});
