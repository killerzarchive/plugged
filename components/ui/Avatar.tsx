import { useColors } from "@/contexts/theme";
import { layout } from "@/constants/layout";
import { getAvatarColor } from "@/lib/avatarColor";
import React from "react";
import { Image, Text, View, ViewStyle } from "react-native";

interface AvatarProps {
  uri?: string | null;
  name?: string;
  size?: number;
  style?: ViewStyle;
  active?: boolean;
}

export function Avatar({ uri, name, size = layout.avatarSm, style, active = false }: AvatarProps) {
  const C = useColors();
  const radius = size / 2;
  const fontSize = size * 0.38;

  const activeRing = active ? (
    <View style={{
      position: "absolute",
      top: -3, left: -3,
      width: size + 6, height: size + 6, borderRadius: radius + 3,
      borderWidth: 1.5, borderColor: C.accent,
    }} />
  ) : null;

  if (uri) {
    return (
      <View style={[{ width: size, height: size }, style]}>
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: radius }}
        />
        {activeRing}
      </View>
    );
  }

  return (
    <View style={[{ width: size, height: size }, C.elevation1, style]}>
      <View style={{
        width: size, height: size, borderRadius: radius,
        backgroundColor: getAvatarColor(name),
        alignItems: "center", justifyContent: "center",
      }}>
        <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize }}>
          {name ? name.charAt(0).toUpperCase() : "?"}
        </Text>
      </View>
      {activeRing}
    </View>
  );
}
