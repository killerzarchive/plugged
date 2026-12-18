import { Avatar } from "@/components/ui/Avatar";
import { squircle } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";

export interface ClusterPerson {
  id: string;
  name: string;
  pfp?: string | null;
}

export interface AvatarClusterProps {
  business: { name: string; avatar?: string | null };
  /** People who checked in, most recent first, no duplicates. */
  people: ClusterPerson[];
  style?: ViewStyle;
}

const WIDTH = 122;
const HEIGHT = 104;
const RING = 3;
const FACE = 36;
const CENTER = { x: 35, y: 28, size: 52 };
const SLOTS = [
  { x: 84, y: 14 },
  { x: 2, y: 12 },
  { x: 6, y: 62 },
  { x: 44, y: -4 },
];
const MORE = { x: 82, y: 60, size: 38 };

/**
 * The business in the middle with the people who support it gathered around.
 * Only real check-ins appear; with none, the business stands alone.
 */
export function AvatarCluster({ business, people, style }: AvatarClusterProps) {
  const C = useColors();

  if (people.length === 0) {
    return (
      <View style={[styles.wrap, styles.solo, style]}>
        <Avatar uri={business.avatar} name={business.name} size={72} />
      </View>
    );
  }

  const shown = people.slice(0, SLOTS.length);
  const extra = people.length - shown.length;
  const ring = (x: number, y: number, size: number): ViewStyle => ({
    left: x - RING,
    top: y - RING,
    padding: RING,
    borderRadius: squircle(size) + RING,
    backgroundColor: C.card,
  });

  return (
    <View style={[styles.wrap, style]}>
      {shown.map((p, i) => (
        <View key={p.id} style={[styles.item, ring(SLOTS[i].x, SLOTS[i].y, FACE)]}>
          <Avatar uri={p.pfp} name={p.name} size={FACE} />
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
        <Avatar uri={business.avatar} name={business.name} size={CENTER.size} />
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
    borderRadius: squircle(MORE.size),
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontFamily: "Roobert-Bold", fontSize: 13 },
});
