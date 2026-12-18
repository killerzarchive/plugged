import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import { Sparkles } from "lucide-react-native";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, ViewStyle } from "react-native";

export interface Chip {
  id: string;
  label: string;
}

export interface ChipRowProps {
  chips: Chip[];
  /** null selects the leading "for you" chip. */
  activeId: string | null;
  onChange: (id: string | null) => void;
  style?: ViewStyle;
}

/**
 * Horizontal topic chips, led by "for you".
 *
 * @example <ChipRow chips={topics} activeId={topic} onChange={setTopic} />
 */
export function ChipRow({ chips, activeId, onChange, style }: ChipRowProps) {
  const C = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, style]}
      contentContainerStyle={styles.row}
    >
      {[null, ...chips].map((chip) => {
        const id = chip?.id ?? null;
        const active = id === activeId;
        return (
          <TouchableOpacity
            key={id ?? "for-you"}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(active ? null : id);
            }}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.chip,
              { backgroundColor: active ? C.card2 : C.bg, borderColor: active ? C.txt : C.border },
            ]}
          >
            {!chip && <Sparkles size={15} color={C.txt} strokeWidth={2.2} />}
            <Text style={[styles.label, active && styles.labelActive, { color: C.txt }]}>
              {chip ? chip.label.toLowerCase() : "for you"}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: { paddingHorizontal: 14, paddingBottom: 12, gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 19,
    borderWidth: layout.borderWidth * 2,
  },
  label: { fontFamily: "Roobert-Medium", fontSize: 14, letterSpacing: -0.2 },
  labelActive: { fontFamily: "Roobert-Bold" },
});
