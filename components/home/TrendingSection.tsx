import { SectionHeader } from "@/components/ui/SectionHeader";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { FlatList, StyleSheet, Text, View, ViewStyle } from "react-native";
import { TrendingCard, TrendingItem } from "./TrendingCard";

export type { TrendingItem };

export interface TrendingSectionProps {
  title: string;
  items: TrendingItem[];
  onSeeAll?: () => void;
  onPressItem?: (item: TrendingItem) => void;
  style?: ViewStyle;
}

export function TrendingSection({
  title,
  items,
  onSeeAll,
  onPressItem,
  style,
}: TrendingSectionProps) {
  const C = useColors();

  return (
    <View style={style}>
      <SectionHeader title={title} onSeeAll={onSeeAll} />
      {items.length === 0 ? (
        <View style={[styles.empty, { borderColor: C.border2 }]}>
          <Text style={[styles.emptyText, { color: C.txt3 }]}>
            Nothing here yet
          </Text>
        </View>
      ) : (
        <FlatList
          horizontal
          data={items}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TrendingCard item={item} onPress={() => onPressItem?.(item)} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: layout.screenPadding,
    gap: 10,
  },
  empty: {
    marginHorizontal: layout.screenPadding,
    height: 110,
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 12,
  },
});
