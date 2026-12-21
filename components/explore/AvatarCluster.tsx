import { Avatar } from "@/components/ui/Avatar";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import type { Supporter } from "@/lib/supporters";
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";

export interface AvatarClusterProps {
  business: { id?: string | number; name: string; avatar?: string | null };
  /** People who checked in, most recent first, no duplicates. */
  people: Supporter[];
  style?: ViewStyle;
}

// Tight on purpose: the faces tuck behind the business and each other,
// separated by a black ring.
const WIDTH = 102;
const HEIGHT = 88;
const RING = 4;
const FACE = 34;
const CENTER = { x: 28, y: 20, size: 50 };
const SLOTS = [
  { x: 66, y: 6 },
  { x: 0, y: 8 },
  { x: 4, y: 52 },
  { x: 36, y: -6 },
];
const MORE = { x: 64, y: 50, size: 34 };

/**
 * The business in the middle with the people who support it gathered around.
 * Only real check-ins appear; with none, the business stands alone. Everything is a full circle;
 * faces without a photo get their own light colour (`getAvatarColor`).
 */
export function AvatarCluster({ business, people, style }: AvatarClusterProps) {
  const C = useColors();
  // Same colour as the business's Recommended card when it has no photo.
  const bizColor = getAvatarColor(String(business.id ?? business.name));

  if (people.length === 0) {
    return (
      <View style={[styles.wrap, styles.solo, style]}>
        <Avatar uri={business.avatar} name={business.name} size={72} radius={36} color={bizColor} />
      </View>
    );
  }

  const shown = people.slice(0, SLOTS.length);
  const extra = people.length - shown.length;
  const ring = (x: number, y: number, size: number): ViewStyle => ({
    left: x - RING,
    top: y - RING,
    padding: RING,
    borderRadius: size / 2 + RING,
    backgroundColor: C.bg,
  });

  return (
    <View style={[styles.wrap, style]}>
      {shown.map((p, i) => (
        <View key={p.id} style={[styles.item, ring(SLOTS[i].x, SLOTS[i].y, FACE)]}>
          <Avatar uri={p.pfp} name={p.name} size={FACE} radius={FACE / 2} color={getAvatarColor(String(p.id))} />
        </View>
      ))}
      {extra > 0 && (
        <View style={[styles.item, ring(MORE.x, MORE.y, MORE.size)]}>
          <View style={[styles.more, { backgroundColor: C.card2 }]}>
            <Text style={[styles.moreText, { color: C.txt2 }]}>+{extra > 99 ? "99" : extra}</Text>
          </View>
        </View>
      )}
      <View style={[styles.item, ring(CENTER.x, CENTER.y, CENTER.size)]}>
        <Avatar uri={business.avatar} name={business.name} size={CENTER.size} radius={CENTER.size / 2} color={bizColor} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: WIDTH, height: HEIGHT },
  solo: { alignItems: "center", justifyContent: "center" },
  item: { position: "absolute" },
  more: {
    width: MORE.size,
    height: MORE.size,
    borderRadius: MORE.size / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontFamily: "Roobert-Bold", fontSize: 13 },
});
