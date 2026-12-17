import { isLiveStory, storyHoursLeft } from "@/lib/proof";
import { getAvatarColor } from "@/lib/avatarColor";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, MapPin, X } from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Proof stories are shown over the photo itself, so this screen is always
// dark regardless of theme — like every full-screen photo viewer.
const INK = "#FFFFFF";
const INK_DIM = "rgba(255,255,255,0.6)";
const SCRIM = "rgba(0,0,0,0.45)";
const STORY_MS = 5000;

const STORIES_QUERY = gql`
  query BusinessStories($businessId: Int!) {
    business(businessId: $businessId) {
      id
      name
      location { address }
      posts {
        id
        media
        type
        createdAt
        author { id name pfp }
      }
    }
  }
`;

interface StoryPost {
  id: string;
  media?: string | null;
  type?: string | null;
  createdAt?: string | null;
  author?: { id: string; name: string; pfp?: string | null } | null;
}

interface StoriesData {
  business: {
    id: string;
    name: string;
    location?: { address?: string | null } | null;
    posts?: StoryPost[] | null;
  } | null;
}

export default function StoryViewer() {
  const insets = useSafeAreaInsets();
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  const numId = businessId ? parseInt(businessId, 10) : 0;

  const { data, loading } = useQuery<StoriesData>(STORIES_QUERY, {
    variables: { businessId: numId },
    skip: !numId,
    fetchPolicy: "cache-and-network",
  });

  const [now] = useState(() => Date.now());
  const stories = useMemo(
    () =>
      (data?.business?.posts ?? [])
        .filter((p) => isLiveStory(p, now))
        .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "")),
    [data, now],
  );

  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);

  const close = () => router.back();

  const next = () => {
    if (index < stories.length - 1) setIndex((i) => i + 1);
    else close();
  };
  const prev = () => setIndex((i) => Math.max(0, i - 1));

  // Auto-advance: restart the bar on every story change.
  useEffect(() => {
    if (!stories.length) return;
    cancelAnimation(progress);
    progress.value = 0;
    progress.value = withTiming(1, { duration: STORY_MS, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(next)();
    });
    return () => cancelAnimation(progress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, stories.length]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const story = stories[index];

  if (loading && !data) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={INK} />
      </View>
    );
  }

  if (!story || !data?.business) {
    return (
      <View style={[styles.root, styles.center]}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.emptyTitle}>No stories right now</Text>
        <Text style={styles.emptySub}>Proof photos disappear after 24 hours.</Text>
        <TouchableOpacity onPress={close} activeOpacity={0.82} style={styles.emptyBtn}>
          <Text style={styles.emptyBtnText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const author = story.author;
  const hoursLeft = story.createdAt ? storyHoursLeft(story.createdAt, now) : 0;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <Image source={{ uri: story.media ?? undefined }} style={StyleSheet.absoluteFill} resizeMode="cover" />

      {/* Tap zones: left third goes back, the rest goes forward */}
      <View style={styles.tapRow}>
        <Pressable style={styles.tapPrev} onPress={prev} />
        <Pressable style={styles.tapNext} onPress={next} />
      </View>

      {/* Top: progress bars + author */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.bars}>
          {stories.map((s, i) => (
            <View key={s.id} style={styles.barTrack}>
              {i < index && <View style={[styles.barFill, styles.barFull]} />}
              {i === index && <Animated.View style={[styles.barFill, barStyle]} />}
            </View>
          ))}
        </View>
        <View style={styles.authorRow}>
          <View style={[styles.avatar, { backgroundColor: getAvatarColor(author?.name) }]}>
            {author?.pfp ? (
              <Image source={{ uri: author.pfp }} style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={styles.avatarInitial}>{author?.name?.[0]?.toUpperCase() ?? "?"}</Text>
            )}
          </View>
          <Pressable
            style={styles.authorText}
            onPress={() => {
              if (author?.id) router.push(`/user/${author.id}`);
            }}
          >
            <Text style={styles.authorName} numberOfLines={1}>{author?.name ?? "Someone"}</Text>
            <Text style={styles.authorMeta}>Supported · expires in {hoursLeft}h</Text>
          </Pressable>
          <TouchableOpacity
            onPress={close}
            activeOpacity={0.82}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <X size={22} color={INK} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom: location pin → business */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          Haptics.selectionAsync();
          router.replace(`/business/${data.business!.id}`);
        }}
        style={[styles.pin, { bottom: insets.bottom + 20 }]}
      >
        <MapPin size={16} color={INK} strokeWidth={2} />
        <View style={styles.pinText}>
          <Text style={styles.pinName} numberOfLines={1}>{data.business.name}</Text>
          {data.business.location?.address ? (
            <Text style={styles.pinAddr} numberOfLines={1}>{data.business.location.address}</Text>
          ) : null}
        </View>
        <ChevronRight size={16} color={INK} strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  tapRow: { ...StyleSheet.absoluteFill, flexDirection: "row" },
  tapPrev: { flex: 1 },
  tapNext: { flex: 2 },
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 12, gap: 10 },
  bars: { flexDirection: "row", gap: 4 },
  barTrack: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)", overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: INK },
  barFull: { width: "100%" },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: { color: "#000000", fontFamily: "Roobert-Bold", fontSize: 14 },
  authorText: { flex: 1 },
  authorName: {
    color: INK,
    fontFamily: "Roobert-SemiBold",
    fontSize: 14,
    textShadowColor: SCRIM,
    textShadowRadius: 6,
  },
  authorMeta: {
    color: INK_DIM,
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    textShadowColor: SCRIM,
    textShadowRadius: 6,
  },
  pin: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: SCRIM,
  },
  pinText: { flex: 1 },
  pinName: { color: INK, fontFamily: "Roobert-SemiBold", fontSize: 14 },
  pinAddr: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 11, marginTop: 1 },
  emptyTitle: { color: INK, fontFamily: "Roobert-Bold", fontSize: 18 },
  emptySub: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 13, marginTop: 6 },
  emptyBtn: {
    marginTop: 20,
    paddingHorizontal: 22,
    height: 42,
    borderRadius: 21,
    backgroundColor: INK,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { color: "#000000", fontFamily: "Roobert-Bold", fontSize: 14 },
});
