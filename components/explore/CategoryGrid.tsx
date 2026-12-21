import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import type { LucideIcon } from "lucide-react-native";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface CategoryItem {
  /** null is the leading "All" tile. */
  id: string | null;
  label: string;
  Icon: LucideIcon;
}

export interface CategoryGridProps {
  items: CategoryItem[];
  activeId: string | null;
  onChange: (id: string | null) => void;
  style?: ViewStyle;
}

const TILE = 64;
const COLUMN = 82;

/**
 * Two rows of icon tiles that scroll sideways, for picking a cause or category.
 * Tapping the active tile goes back to "All".
 *
 * @example <CategoryGrid items={items} activeId={topic} onChange={setTopic} />
 */
export function CategoryGrid({ items, activeId, onChange, style }: CategoryGridProps) {
  const C = useColors();
  // Fill column by column, top then bottom, so both rows scroll together.
  const columns: CategoryItem[][] = [];
  for (let i = 0; i < items.length; i += 2) columns.push(items.slice(i, i + 2));

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={[styles.scroll, style]}
    >
      {columns.map((column) => (
        <View key={column.map((c) => c.id ?? "all").join("|")} style={styles.column}>
          {column.map(({ id, label, Icon }) => {
            const active = id === activeId;
            return (
              <TouchableOpacity
                key={id ?? "all"}
                onPress={() => {
                  Haptics.selectionAsync();
                  onChange(active ? null : id);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                style={styles.item}
              >
                <View style={[styles.tile, { backgroundColor: active ? C.accent : C.card }]}>
                  <Icon size={26} color={active ? C.accentInv : C.txt} strokeWidth={1.8} />
                </View>
                <Text style={[styles.label, { color: active ? C.txt : C.txt2 }]} numberOfLines={2}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { paddingHorizontal: 14, gap: 4 },
  column: { width: COLUMN, gap: 16 },
  item: { alignItems: "center", gap: 8 },
  tile: { width: TILE, height: TILE, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Roobert-Medium", fontSize: 12, lineHeight: 15, textAlign: "center", minHeight: 30 },
});
