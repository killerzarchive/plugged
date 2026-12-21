import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import { LucideIcon, Sparkles } from "lucide-react-native";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, ViewStyle } from "react-native";

export interface Chip {
  id: string;
  label: string;
  /** Shown before the label, e.g. a sprout for "vegan". */
  Icon?: LucideIcon;
}

export interface ChipRowProps {
  chips: Chip[];
  /** null selects the leading chip. */
  activeId: string | null;
  /** Replaces the leading "for you" chip (and its sparkle), e.g. "all ownership". */
  allLabel?: string;
  /** Smaller chips, for a second row of sub-topics. */
  compact?: boolean;
  /** No leading chip: tapping the chosen chip again clears it. */
  noLead?: boolean;
  onChange: (id: string | null) => void;
  style?: ViewStyle;
}

/**
 * Horizontal topic chips, led by "for you" (or `allLabel`).
 *
 * @example <ChipRow chips={topics} activeId={topic} onChange={setTopic} />
 * @example <ChipRow chips={tags} activeId={tag} onChange={setTag} allLabel="all ownership" compact />
 * @example <ChipRow chips={lists} activeId={topic} onChange={setTopic} noLead />
 */
export function ChipRow({ chips, activeId, onChange, allLabel, compact = false, noLead = false, style }: ChipRowProps) {
  const C = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, style]}
      contentContainerStyle={styles.row}
    >
      {(noLead ? chips : [null, ...chips]).map((chip) => {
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
              compact && styles.chipCompact,
              { backgroundColor: active ? 'white' : C.bg, borderColor: active ? C.txt : C.border },
            ]}
          >
            {chip?.Icon && (
              <chip.Icon
                size={compact ? 13 : 15}
                color={active ? 'black' : 'white'}
                fill={active ? 'black' : 'none'}
                strokeWidth={2.2}
              />
            )}
            {!chip && !allLabel && <Sparkles
                size={15}
                color={active ? 'black' : 'white'}
                fill={active ? 'black' : 'none'}
                strokeWidth={2.2}
              />}
            <Text style={[styles.label, compact && styles.labelCompact, active && styles.labelActive, { color: active ? 'black' : 'white' }]}>
              {chip ? chip.label.toLowerCase() : (allLabel ?? "for you")}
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
    height: 37,
    paddingHorizontal: 18,
    borderRadius: 15,
    borderWidth: layout.borderWidth * 2,
  },
  chipCompact: { height: 31, paddingHorizontal: 14 },
  labelCompact: { fontSize: 12 },
  label: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.2 },
  labelActive: { fontFamily: "Roobert-Bold" },
});
