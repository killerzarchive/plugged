import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface LoadErrorProps {
  onRetry: () => void;
  style?: ViewStyle;
}

/**
 * Shown when businesses fail to load, so an outage never looks like
 * "no businesses".
 *
 * @example {error && !data && <LoadError onRetry={() => { refetch(); }} />}
 */
export function LoadError({ onRetry, style }: LoadErrorProps) {
  const C = useColors();
  return (
    <View style={[styles.box, { backgroundColor: C.card, borderColor: C.border }, style]}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: C.txt }]}>Couldn&apos;t load businesses</Text>
        <Text style={[styles.sub, { color: C.txt3 }]}>The server isn&apos;t responding. Try again in a minute.</Text>
      </View>
      <TouchableOpacity onPress={onRetry} activeOpacity={0.82} style={[styles.btn, { backgroundColor: C.accent }]}>
        <Text style={[styles.btnText, { color: C.accentInv }]}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    margin: 16,
    padding: 14,
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
  },
  text: { flex: 1 },
  title: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  sub: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  btn: { height: 34, paddingHorizontal: 14, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "Roobert-Bold", fontSize: 12 },
});
