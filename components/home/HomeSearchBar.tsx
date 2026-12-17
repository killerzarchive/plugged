import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { Map, Search } from "lucide-react-native";
import React from "react";
import { StyleSheet, TextInput, TouchableOpacity, View, ViewStyle } from "react-native";

export interface HomeSearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  onPressMap?: () => void;
  onSubmit?: () => void;
  style?: ViewStyle;
}

export function HomeSearchBar({
  value,
  onChangeText,
  placeholder = "Search venues, events…",
  onPressMap,
  onSubmit,
  style,
}: HomeSearchBarProps) {
  const C = useColors();

  return (
    <View style={[styles.row, style]}>
      <View style={[styles.searchBar, { backgroundColor: C.input, borderColor: C.border }]}>
        <Search size={16} color={C.txt3} strokeWidth={1.8} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          placeholderTextColor={C.txt3}
          returnKeyType="search"
          style={[styles.input, { color: C.txt }]}
        />
      </View>
      <TouchableOpacity
        onPress={onPressMap}
        activeOpacity={0.82}
        style={[styles.mapBtn, { backgroundColor: C.accent, borderColor: C.accent }]}
      >
        <Map size={17} color={C.accentInv} strokeWidth={1.8} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: layout.screenPadding,
    paddingVertical: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
    borderRadius: 40,
    borderWidth: layout.borderWidth,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    fontFamily: "Roobert-Regular",
    fontSize: 14,
  },
  mapBtn: {
    width: layout.inputHeight,
    height: 40,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
});
