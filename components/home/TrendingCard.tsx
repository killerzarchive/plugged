import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface TrendingItem {
  id: string;
  name: string;
  area?: string;
  imageUri?: string;
  count?: number;
  rank?: number;
}

export interface TrendingCardProps {
  item: TrendingItem;
  onPress?: () => void;
}

export function TrendingCard({ item, onPress }: TrendingCardProps) {
  const C = useColors();

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.82} style={styles.wrap}>
      <View style={[styles.image, { backgroundColor: C.card2 }]}>
        {item.imageUri && (
          <Image source={{ uri: item.imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        )}
        {item.rank != null && (
          <View style={[styles.rankBadge, { backgroundColor: C.pill }]}>
            <Text style={[styles.rankText, { color: C.txt }]}>#{item.rank}</Text>
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>
          {item.name}
        </Text>
        {item.area && (
          <Text style={[styles.area, { color: C.txt3 }]} numberOfLines={1}>
            {item.area}
          </Text>
        )}
        {item.count != null && (
          <View style={styles.countRow}>
            <View style={[styles.dot, { backgroundColor: C.txt }]} />
            <Text style={[styles.count, { color: C.txt }]}>{item.count}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 130,
  },
  image: {
    width: "100%",
    height: 90,
    borderRadius: layout.cardRadius,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  rankBadge: {
    position: "absolute",
    left: 6,
    bottom: 6,
    borderRadius: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rankText: {
    fontFamily: "Roobert-Bold",
    fontSize: 9,
  },
  info: {
    padding: 8,
    gap: 2,
  },
  name: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
    letterSpacing: -0.2,
  },
  area: {
    fontFamily: "Roobert-Regular",
    fontSize: 10,
  },
  countRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  count: {
    fontFamily: "Roobert-Medium",
    fontSize: 10,
  },
});
