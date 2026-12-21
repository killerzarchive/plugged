import { Glass } from "@/components/ui/Glass";
import { useColors } from "@/contexts/theme";
import { isLiveStory, StoryLike, thumbnailOf } from "@/lib/proof";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface LiveCheckinsProps {
  businessId: string | number;
  /** The business's posts; only today's proof (live stories) is shown. */
  posts?: StoryLike[] | null;
  /** When the list was last refreshed, so stories expire on time. */
  now: number;
  style?: ViewStyle;
}

/** Up to this many photos, then "+N". */
const MAX_FACES = 3;
const SIZE = 30;

/**
 * Today's check-in photos as small rounded pictures stacked on a card's photo:
 * the newest three with a blue live ring, then "+N" for the rest. Tapping opens
 * the business's stories. Renders nothing when nobody checked in today.
 *
 * @example <LiveCheckins businessId={b.id} posts={b.posts} now={now} style={styles.live} />
 */
export function LiveCheckins({ businessId, posts, now, style }: LiveCheckinsProps) {
  const C = useColors();
  const live = useMemo(() => {
    return (posts ?? [])
      .filter((p) => isLiveStory(p, now) && !!thumbnailOf(p))
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }, [posts, now]);

  if (live.length === 0) return null;
  const shown = live.slice(0, MAX_FACES);
  const more = live.length - shown.length;

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/stories/${businessId}`);
      }}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`${live.length} check-in${live.length === 1 ? "" : "s"} today. Watch them.`}
      hitSlop={6}
      style={[styles.row, style]}
    >
      {shown.map((p, i) => (
        <View
          key={`${p.createdAt}-${i}`}
          style={[styles.ring, { borderColor: C.checkin, marginLeft: i === 0 ? 0 : -14, zIndex: MAX_FACES - i }]}
        >
          <Image source={{ uri: thumbnailOf(p) ?? undefined }} style={[styles.photo, { backgroundColor: C.card2 }]} />
        </View>
      ))}
      {more > 0 ? (
        <Glass edgeHighlight={false} radius={SIZE / 2} intensity={10} style={styles.more}>
          <Text style={styles.moreText}>+{more}</Text>
        </Glass>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  ring: {
    width: SIZE + 6,
    height: SIZE + 6,
    borderRadius: (SIZE + 6) / 2,
    borderWidth: 2,
    padding: 1,
  },
  photo: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  more: {
    height: 20,
    minWidth: 20,
    marginLeft: 6,
    paddingHorizontal: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  // On the photo, so white in every theme (like the badge beside it).
  moreText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1, color: "#FFFFFF" },
});
