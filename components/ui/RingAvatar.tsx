import { Avatar } from "@/components/ui/Avatar";
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";

export interface RingAvatarProps {
  uri?: string | null;
  name?: string;
  /** The avatar itself; the ring adds `2 * (RING_GAP + RING)`. */
  size?: number;
  ringColor: string;
  style?: ViewStyle;
}

/** Space between the avatar and its ring. */
const RING_GAP = 2.5;
const RING = 1.5;

/** Rounder than the usual squircle, short of a full circle. */
export const ringAvatarRadius = (size: number) => Math.round(size * 0.42);

/**
 * Your avatar with a detached ring around it, as in the tab header and the Profile tab.
 *
 * @example <RingAvatar uri={me.pfp} name={me.name} size={25} ringColor={C.txt} />
 */
export function RingAvatar({ uri, name, size = 25, ringColor, style }: RingAvatarProps) {
  const radius = ringAvatarRadius(size);
  return (
    <View style={[styles.ring, { borderColor: ringColor, borderRadius: radius + RING_GAP + RING }, style]}>
      <Avatar uri={uri} name={name} size={size} radius={radius} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { padding: RING_GAP, borderWidth: RING },
});
