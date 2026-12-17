/**
 * Horizontally scrolling row of category chips (icon + label).
 *
 * @example
 * <CategoryIconRow
 *   categories={[{ id: "cafe", label: "Café", Icon: Coffee }]}
 *   activeId={active}
 *   onPress={(id) => setActive((cur) => (cur === id ? null : id))}
 * />
 */
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, ViewStyle } from "react-native";

export interface CategoryIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export interface CategoryItem {
  id: string;
  label: string;
  // Accepts lucide icons as well as custom components — anything matching
  // this loose call shape.
  Icon: React.ComponentType<CategoryIconProps>;
}

export interface CategoryIconRowProps {
  categories: CategoryItem[];
  activeId?: string | null;
  onPress?: (id: string) => void;
  size?: "lg" | "sm";
  style?: ViewStyle;
}

export function CategoryIconRow({
  categories,
  activeId = null,
  onPress,
  size = "lg",
  style,
}: CategoryIconRowProps) {
  const C = useColors();
  const iconSize = size === "lg" ? 16 : 14;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, style]}
    >
      {categories.map((cat) => {
        const active = cat.id === activeId;
        const { Icon } = cat;
        const fg = active ? C.accentInv : C.txt;
        return (
          <TouchableOpacity
            key={cat.id}
            onPress={() => onPress?.(cat.id)}
            activeOpacity={0.82}
            style={[
              styles.item,
              size === "lg" && styles.itemLg,
              {
                backgroundColor: active ? C.accent : C.card,
                borderColor: active ? C.accent : C.border,
              },
            ]}
          >
            <Icon size={iconSize} color={fg} strokeWidth={2} />
            <Text style={[styles.label, { color: fg }]} numberOfLines={1}>
              {cat.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: layout.screenPadding,
    gap: 8,
    marginTop: 12,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: layout.borderWidth,
  },
  itemLg: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
  },
  label: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
    letterSpacing: -0.1,
  },
});
