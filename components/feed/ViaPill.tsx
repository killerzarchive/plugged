import { Glass } from "@/components/ui/Glass";
import React from "react";
import { Image, StyleSheet, Text, ViewStyle } from "react-native";

export interface ViaPillProps {
  /** Who posted the check-in this one came from. */
  name?: string | null;
  /** That post's photo, while it's still live. */
  media?: string | null;
  style?: ViewStyle;
}

// The pill sits on photos, so it stays white-on-glass in every theme.
const INK = "#FFFFFF";

/**
 * Frosted "plugged in by Ana" pill (this person checked in from Ana's post), laid over a proof photo: on proof posts,
 * in the story viewer and on the photo you're about to post.
 *
 * @example <ViaPill name={via.author?.name} media={via.media} />
 */
export function ViaPill({ name, media, style }: ViaPillProps) {
  const first = name?.trim().split(/\s+/)[0] || "someone";
  return (
    <Glass edgeHighlight={false} style={[styles.pill, ...(media ? [] : [styles.pillNoThumb]), ...(style ? [style] : [])]} radius={14} intensity={40}>
      {media ? <Image source={{ uri: media }} style={styles.thumb} resizeMode="cover" /> : null}
      <Text style={styles.text} numberOfLines={1}>
        plugged in by <Text style={styles.name}>{first}</Text>
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 7, height: 30, paddingLeft: 4, paddingRight: 11 },
  pillNoThumb: { paddingLeft: 11 },
  thumb: { width: 22, height: 22, borderRadius: 8 },
  text: { flexShrink: 1, fontFamily: "Roobert-Medium", fontSize: 12, color: INK },
  name: { fontFamily: "Roobert-Bold" },
});
