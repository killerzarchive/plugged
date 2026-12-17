import { useColors } from "@/contexts/theme";
import { layout } from "@/constants/layout";
import { BlurView } from "expo-blur";
import React from "react";
import { Platform, StyleSheet, View, ViewProps, ViewStyle } from "react-native";

/**
 * The closest realistic approximation of Apple's Liquid Glass material
 * achievable in React Native: a native blur (expo-blur's BlurView, backed
 * by UIVisualEffectView on iOS) plus a translucent tint for legibility and
 * a hairline edge highlight to sell the "glass" read. It's frosted
 * translucency, not Liquid Glass's real-time GPU refraction/specular
 * highlights — nothing in the RN ecosystem can reproduce that, since it's
 * rendered natively via Core Animation/Metal with no public RN bridge.
 *
 * NOTE: this wrapper clips to `radius` via `overflow: hidden`, which also
 * clips box-shadows. If you need this to float with a drop shadow, wrap it
 * in your own shadow View (`style={[{ borderRadius: radius }, C.elevation2]}`)
 * rather than adding shadow props here — see CustomTabBar for the pattern.
 */
interface GlassProps extends Omit<ViewProps, "style"> {
  children?: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  /** Blur strength, 0–100. Defaults to a medium "material" strength. */
  intensity?: number;
  radius?: number;
  /** Subtle top-edge highlight + hairline border, on by default. */
  edgeHighlight?: boolean;
}

export function Glass({
  children,
  style,
  intensity = 50,
  radius = layout.cardRadius,
  edgeHighlight = true,
  ...rest
}: GlassProps) {
  const C = useColors();

  return (
    <View style={[{ borderRadius: radius, overflow: "hidden" }, style]} {...rest}>
      <BlurView
        intensity={intensity}
        tint={C.dark ? "dark" : "light"}
        style={StyleSheet.absoluteFill}
        {...(Platform.OS === "android" ? { experimentalBlurMethod: "dimezisBlurView" as const } : null)}
      />
      {/* Tint so content stays legible over any background the glass sits on */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: C.dark ? "rgba(0,0,0,0.32)" : "rgba(255,255,255,0.4)" },
        ]}
      />
      {edgeHighlight && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: radius,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: C.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.6)",
            },
          ]}
        />
      )}
      {children}
    </View>
  );
}

export default Glass;
