import { useColors } from "@/contexts/theme";
import { layout } from "@/constants/layout";
import React from "react";
import { Text, TouchableOpacity, View, ViewStyle } from "react-native";

interface SectionHeaderProps {
  title: string;
  onSeeAll?: () => void;
  style?: ViewStyle;
}

export function SectionHeader({ title, onSeeAll, style }: SectionHeaderProps) {
  const C = useColors();
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 18,
          paddingHorizontal: layout.screenPadding,
          paddingBottom: 10,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 6, height: 6, backgroundColor: C.txt }} />
        <Text
          style={{
            color: C.txt,
            fontSize: 18,
            fontFamily: "Roobert-Bold",
            letterSpacing: -0.5,
          }}
        >
          {title}
        </Text>
      </View>
      {onSeeAll && (
        <TouchableOpacity onPress={onSeeAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text
            style={{
              color: C.txt3,
              fontSize: 11,
              fontFamily: "Roobert-SemiBold",
              letterSpacing: 1,
              textTransform: "uppercase",
            }}
          >
            All →
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
