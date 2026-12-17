import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface PromoBannerProps {
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  imageUri?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export function PromoBanner({
  title,
  subtitle,
  ctaLabel,
  imageUri,
  onPress,
  style,
}: PromoBannerProps) {
  const C = useColors();
  const isEmpty = !title && !subtitle && !imageUri;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      disabled={!onPress}
      style={[styles.wrap, style]}
    >
      <View
        style={[
          styles.card,
          {
            borderWidth: layout.borderWidth,
            borderColor: isEmpty ? C.border2 : C.border,
            borderStyle: isEmpty ? "dashed" : "solid",
          },
        ]}
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : null}

        <View style={styles.content}>
          <Text style={[styles.title, { color: C.txt }]} numberOfLines={2}>
            {title ?? "Promo banner"}
          </Text>
          <Text style={[styles.subtitle, { color: C.txt3 }]} numberOfLines={2}>
            {subtitle ?? "Add promo copy, an offer, or a featured drop here."}
          </Text>
          {ctaLabel && (
            <View style={[styles.cta, { backgroundColor: C.accent }]}>
              <Text style={[styles.ctaText, { color: C.accentInv }]}>{ctaLabel}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: layout.screenPadding,
    borderRadius: layout.cardRadiusLg,
  },
  card: {
    minHeight: 130,
    borderRadius: layout.cardRadiusLg,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  content: {
    padding: layout.cardPadding,
    gap: 4,
  },
  title: {
    fontFamily: "Roobert-Bold",
    fontSize: 16,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: "Roobert-Regular",
    fontSize: 12,
    lineHeight: 17,
  },
  cta: {
    alignSelf: "flex-start",
    marginTop: 8,
    height: 32,
    borderRadius: 9,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: {
    fontFamily: "Roobert-Bold",
    fontSize: 12,
  },
});
