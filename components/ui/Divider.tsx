import { useColors } from "@/contexts/theme";
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";

export interface DividerProps {
  style?: ViewStyle;
}

/** A super-light hairline separator between sections — uses C.txt4, the
 * lightest opacity step, so it reads as a whisper of a line, not a border. */
export function Divider({ style }: DividerProps) {
  const C = useColors();
  return (
    <View
      style={[
        styles.line,
        { backgroundColor: C.txt4 },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth,
    width: "100%",
  },
});
