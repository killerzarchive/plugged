import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { useColors } from "@/contexts/theme";

export interface WordmarkProps {
  size?: number;
  style?: ViewStyle;
}

/**
 * The lowercase "plugged" wordmark with the app's blue dot, as on every title.
 *
 * @example <Wordmark size={28} />
 */
export function Wordmark({ size = 26, style }: WordmarkProps) {
  const C = useColors();
  const dot = Math.round(size * 0.32);
  return (
    <View style={[styles.row, style]} accessibilityRole="header" accessibilityLabel="plugged">
      <Text style={[styles.text, { color: C.txt, fontSize: size, letterSpacing: -size * 0.055 }]}>plugged</Text>
      <View style={[{ width: dot, height: dot, borderRadius: dot / 2, marginBottom: size * 0.22, backgroundColor: C.checkin }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 3, alignSelf: "flex-start" },
  text: { fontFamily: "Roobert-Heavy" },
});
