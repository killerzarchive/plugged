import { layout, squircle } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { Image, StyleSheet, Text, View, ViewStyle } from "react-native";

export interface AvatarProps {
  uri?: string | null;
  name?: string;
  size?: number;
  style?: ViewStyle;
  /** Corner radius; defaults to the squircle for `size`. */
  radius?: number;
  /** Draws a ring around the avatar (e.g. someone with a live proof story). */
  active?: boolean;
  /** Background behind the initial when there's no photo (e.g. `getAvatarColor(id)`); the initial turns black. */
  color?: string;
}

/**
 * Squircle avatar (rounded square, superellipse-like) for people and businesses.
 *
 * @example <Avatar uri={user.pfp} name={user.name} size={40} active />
 */
export function Avatar({
  uri,
  name,
  size = layout.avatarSm,
  style,
  active = false,
  radius: radiusProp,
  color,
}: AvatarProps) {
  const C = useColors();
  const radius = radiusProp ?? squircle(size);
  const ringGap = 3;

  return (
    <View style={[{ width: size, height: size }, style]}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: radius, backgroundColor: C.card2 }} />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: size, height: size, borderRadius: radius, backgroundColor: color ?? C.card2, borderColor: color ?? C.border },
          ]}
        >
          <Text style={[styles.initial, { fontSize: size * 0.4, color: color ? C.accentInv : C.txt }]}>
            {name ? name.charAt(0).toUpperCase() : "?"}
          </Text>
        </View>
      )}
      {active && (
        <View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              top: -ringGap,
              left: -ringGap,
              width: size + ringGap * 2,
              height: size + ringGap * 2,
              borderRadius: radius + ringGap,
              borderColor: C.accent,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  initial: { fontFamily: "Roobert-Bold" },
  ring: { position: "absolute" },
});
