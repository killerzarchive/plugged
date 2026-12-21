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
  /** Each inner list is one row (e.g. causes on top, lists below); rows scroll together. */
  rows: CategoryItem[][];
  activeId: string | null;
  onChange: (id: string | null) => void;
  style?: ViewStyle;
}

const TILE = 64;
const COLUMN = 82;

/**
 * Rows of icon tiles that scroll sideways together, each row its own kind
 * (causes, then lists). Tapping the active tile goes back to "All".
 *
 * @example <CategoryGrid rows={[causes, lists]} activeId={topic} onChange={setTopic} />
 */
export function CategoryGrid({ rows, activeId, onChange, style }: CategoryGridProps) {
  const C = useColors();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={[styles.scroll, style]}
    >
      <View style={styles.rows}>
        {rows.map((row) => (
          <View key={row.map((c) => c.id ?? "all").join("|")} style={styles.tileRow}>
            {row.map(({ id, label, Icon }) => {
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
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { paddingHorizontal: 14 },
  rows: { gap: 16 },
  tileRow: { flexDirection: "row", gap: 4 },
  item: { width: COLUMN, alignItems: "center", gap: 8 },
  tile: { width: TILE, height: TILE, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Roobert-Medium", fontSize: 12, lineHeight: 15, textAlign: "center", minHeight: 30 },
});
