import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { Image, ImageSourcePropType, ScrollView, View, StyleSheet, Text, TouchableOpacity, ViewStyle } from "react-native";

export interface FilterIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export interface FilterItem {
  id: string;
  label: string;
  // Accepts lucide icons as well as custom components (e.g. an emoji
  // rendered as text) — anything matching this loose call shape.
  Icon?: React.ComponentType<FilterIconProps>;
  /** Takes priority over Icon when set — a small circular thumbnail. */
  imageSource?: ImageSourcePropType;
}

export interface FilterPillsRowProps {
  filters: FilterItem[];
  activeIds?: string[];
  onToggle?: (id: string) => void;
  greeting?: string;
  /** Stack pills into this many rows per column and scroll horizontally, instead of wrapping in place. */
  rows?: number;
  style?: ViewStyle;
}

export function FilterPillsRow({
  filters,
  activeIds = [],
  onToggle,
  greeting,
  rows,
  style,
}: FilterPillsRowProps) {
  const C = useColors();

  function renderPill(f: FilterItem) {
    const active = activeIds.includes(f.id);
    const { Icon, imageSource } = f;
    return (
      <TouchableOpacity
        key={f.id}
        onPress={() => onToggle?.(f.id)}
        activeOpacity={0.82}
        style={[
          styles.pill,
          {
            backgroundColor: active ? C.accent : "transparent",
            borderWidth: active ? 0 : layout.borderWidth,
            borderColor: C.border,
          },
        ]}
      >
        {imageSource ? (
          <Image source={imageSource} style={styles.thumb} resizeMode="cover" />
        ) : (
          Icon && <Icon size={13} color={active ? C.accentInv : C.txt2} strokeWidth={1.8} />
        )}
        <Text style={[styles.labelSm, { color: active ? C.accentInv : C.txt }]}>
          {f.label}
        </Text>
      </TouchableOpacity>
    );
  }

  const columns: FilterItem[][] = [];
  if (rows && rows >= 1) {
    for (let i = 0; i < filters.length; i += rows) {
      columns.push(filters.slice(i, i + rows));
    }
  }

  return (
    <View>
      {greeting ? (
        <View style={{ paddingHorizontal: layout.screenPadding, marginBottom: 14 }}>
          <Text style={[styles.label, { color: C.txt }]}>{greeting}</Text>
        </View>
      ) : null}
      {rows && rows >= 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.scrollRow, style]}
        >
          {columns.map((column, i) => (
            <View key={i} style={styles.column}>
              {column.map(renderPill)}
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={[styles.row, style]}>{filters.map(renderPill)}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: layout.screenPadding,
    gap: 8,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  scrollRow: {
    paddingHorizontal: layout.screenPadding,
    gap: 8,
  },
  column: {
    gap: 8,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    borderRadius: layout.chipRadius,
    paddingLeft: 6,
    paddingRight: 11,
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  label: {
    fontFamily: "Roobert-Bold",
    fontSize: 16,
  },
  labelSm: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
  },
});
