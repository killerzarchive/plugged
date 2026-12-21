import { ProofVideo } from "@/components/feed/ProofVideo";
import { ViaPill } from "@/components/feed/ViaPill";
import { allCheckinSlides, photoSlides, ProofPostVia } from "@/lib/checkinSlides";
import { isVideo, MAX_VIDEO_S, storyHoursLeft, thumbnailOf } from "@/lib/proof";
import { layout, squircle } from "@/constants/layout";
import { timeAgo } from "@/lib/time";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, MapPin, Store, X } from "lucide-react-native";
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
const STORY_MS = 5000;
/** A proof video gets its full length on screen. */
const VIDEO_STORY_MS = MAX_VIDEO_S * 1000;
/** Most check-ins shown at once, so the progress bars stay readable. */
const MAX_CHECKINS = 30;

const STORIES_QUERY = gql`
  query BusinessStories($businessId: Int!) {
    business(businessId: $businessId) {
      id
      name
      avatar
      location { address }
      posts {
        id
        media
        type
        createdAt
        author { id name pfp }
        mediaType
        poster
        via { id media mediaType poster author { id name } }
      }
      checkins { id createdAt user { id name pfp } }
    }
  }
`;

// Every proof post the business page keeps (not only the last 24 h). Asked for
// on its own, errors ignored, so the viewer still works on an older server.
const PROOF_QUERY = gql`
  query BusinessProof($businessId: Int!) {
    business(businessId: $businessId) {
      id
      proofPosts {
        id
        media
        type
        createdAt
        author { id name pfp }
        mediaType
        poster
        via { id media mediaType poster author { id name } }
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
  mediaType?: string | null;
  poster?: string | null;
  via?: ProofPostVia | null;
}

interface StoriesData {
  business: {
    id: string;
    name: string;
    avatar?: string | null;
    location?: { address?: string | null } | null;
    posts?: StoryPost[] | null;
    checkins?: { id: string; createdAt: string; user?: StoryPost["author"] }[] | null;
  } | null;
}

/**
 * Story carousel for a business. By default it plays the last 24 hours of proof
 * photos; with `?show=all` (from the business page) it plays every check-in,
 * newest first, with every proof photo the business page keeps.
 */
export default function StoryViewer() {
  const insets = useSafeAreaInsets();
  const { businessId, show } = useLocalSearchParams<{ businessId: string; show?: string }>();
  const showAll = show === "all";
  const numId = businessId ? parseInt(businessId, 10) : 0;

  const { data, loading } = useQuery<StoriesData>(STORIES_QUERY, {
    variables: { businessId: numId },
    skip: !numId,
    fetchPolicy: "cache-and-network",
  });

  const { data: proofData } = useQuery<{ business: { id: string; proofPosts: StoryPost[] } | null }>(PROOF_QUERY, {
    variables: { businessId: numId },
    skip: !numId || !showAll,
    errorPolicy: "ignore",
  });

  const [now] = useState(() => Date.now());
  // Home's stories last 24 h; from the business page every kept proof photo plays.
  const kept = proofData?.business?.proofPosts;
  const stories = useMemo(
    () =>
      showAll
        ? allCheckinSlides(data?.business?.checkins ?? [], kept ?? data?.business?.posts ?? [], now, MAX_CHECKINS, !!kept)
        : photoSlides(data?.business?.posts ?? [], now),
    [data, kept, now, showAll],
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
    const ms = stories[index]?.media && isVideo(stories[index]) ? VIDEO_STORY_MS : STORY_MS;
    progress.value = withTiming(1, { duration: ms, easing: Easing.linear }, (finished) => {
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
        <Text style={styles.emptyTitle}>{showAll ? "No check-ins yet" : "No stories right now"}</Text>
        <Text style={styles.emptySub}>
          {showAll ? "Be the first to support this business." : "Stories leave Home after 24 hours. Older proof is on the business page."}
        </Text>
        <TouchableOpacity onPress={close} activeOpacity={0.82} style={styles.emptyBtn}>
          <Text style={styles.emptyBtnText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const author = story.author;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top: progress bars + author */}
      <View style={styles.top}>
        <View style={[styles.bars, stories.length > 15 && styles.barsTight]}>
          {stories.map((s, i) => (
            <View key={s.id} style={styles.barTrack}>
              {i < index && <View style={[styles.barFill, styles.barFull]} />}
              {i === index && <Animated.View style={[styles.barFill, barStyle]} />}
            </View>
          ))}
        </View>
        <View style={styles.authorRow}>
          <Pressable
            style={styles.authorTap}
            onPress={() => {
              if (author?.id) router.push(`/user/${author.id}`);
            }}
          >
            <View style={styles.avatar}>
              {author?.pfp ? (
                <Image source={{ uri: author.pfp }} style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={styles.avatarInitial}>{author?.name?.[0]?.toUpperCase() ?? "?"}</Text>
              )}
            </View>
            <View style={styles.authorText}>
              <Text style={styles.authorName} numberOfLines={1}>{author?.name ?? "Someone"}</Text>
              <Text style={styles.authorMeta}>
                {timeAgo(story.createdAt, now)}
                {story.media ? ` · gone in ${storyHoursLeft(story.createdAt, now)}h` : ""}
              </Text>
            </View>
          </Pressable>
          <TouchableOpacity
            onPress={close}
            activeOpacity={0.82}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.closeBtn}
          >
            <X size={18} color={INK} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>
      </View>

      {/* BeReal-style photo card with the business inset */}
      <View style={styles.card}>
        {story.media && isVideo(story) ? (
          <ProofVideo key={story.id} uri={story.media} poster={story.poster} active muted={false} />
        ) : story.media ? (
          <Image source={{ uri: story.media }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={styles.noPhoto}>
            <View style={styles.bigAvatar}>
              {author?.pfp ? (
                <Image source={{ uri: author.pfp }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <Text style={styles.bigInitial}>{author?.name?.[0]?.toUpperCase() ?? "?"}</Text>
              )}
            </View>
            <Text style={styles.noPhotoTitle}>{author?.name ?? "Someone"} checked in</Text>
            <Text style={styles.noPhotoDate}>
              {new Date(story.createdAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            </Text>
          </View>
        )}
        <View style={styles.tapRow}>
          <Pressable style={styles.tapPrev} onPress={prev} />
          <Pressable style={styles.tapNext} onPress={next} />
        </View>
        {story.via ? (
          <ViaPill name={story.via.author?.name} media={thumbnailOf(story.via)} style={styles.via} />
        ) : null}
        <View style={styles.inset} pointerEvents="none">
          {data.business.avatar ? (
            <Image source={{ uri: data.business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <Store size={22} color={INK} strokeWidth={1.8} />
          )}
        </View>
      </View>

      {/* Location pin → business */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          Haptics.selectionAsync();
          router.replace(`/business/${data.business!.id}`);
        }}
        style={styles.pin}
      >
        <View style={styles.pinIcon}>
          <MapPin size={16} color={INK} strokeWidth={2} />
        </View>
        <View style={styles.pinText}>
          <Text style={styles.pinName} numberOfLines={1}>{data.business.name}</Text>
          {data.business.location?.address ? (
            <Text style={styles.pinAddr} numberOfLines={1}>{data.business.location.address}</Text>
          ) : null}
        </View>
        <ChevronRight size={16} color={INK_DIM} strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

const INSET = 64;
const BIG_AVATAR = 144;
const SURFACE = "#161616";

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000", gap: 12 },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  top: { paddingHorizontal: 14, gap: 12 },
  bars: { flexDirection: "row", gap: 4 },
  barsTight: { gap: 2 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.22)", overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: INK },
  barFull: { width: "100%" },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  authorTap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: squircle(38),
    backgroundColor: SURFACE,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: { color: INK, fontFamily: "Roobert-Bold", fontSize: 15 },
  authorText: { flex: 1 },
  authorName: { color: INK, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  authorMeta: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 1 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: SURFACE,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    flex: 1,
    marginHorizontal: 8,
    borderRadius: layout.photoRadius + 4,
    overflow: "hidden",
    backgroundColor: SURFACE,
  },
  noPhoto: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24 },
  bigAvatar: {
    width: BIG_AVATAR,
    height: BIG_AVATAR,
    borderRadius: squircle(BIG_AVATAR),
    backgroundColor: "#2A2824",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  bigInitial: { color: INK, fontFamily: "Roobert-Bold", fontSize: 56 },
  noPhotoTitle: { color: INK, fontFamily: "Roobert-Bold", fontSize: 24, letterSpacing: -0.6, textAlign: "center" },
  noPhotoDate: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 15, marginTop: 6 },
  tapRow: { ...StyleSheet.absoluteFill, flexDirection: "row" },
  via: { position: "absolute", left: 14, bottom: 14, maxWidth: "80%" },
  tapPrev: { flex: 1 },
  tapNext: { flex: 2 },
  inset: {
    position: "absolute",
    top: 14,
    left: 14,
    width: INSET,
    height: INSET,
    borderRadius: squircle(INSET),
    borderWidth: 2.5,
    borderColor: "#000000",
    backgroundColor: SURFACE,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    marginHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: SURFACE,
  },
  pinIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  pinText: { flex: 1 },
  pinName: { color: INK, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.2 },
  pinAddr: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 1 },
  emptyTitle: { color: INK, fontFamily: "Roobert-Bold", fontSize: 18 },
  emptySub: { color: INK_DIM, fontFamily: "Roobert-Regular", fontSize: 13, marginTop: 6 },
  emptyBtn: {
    marginTop: 20,
    paddingHorizontal: 22,
    height: 42,
    borderRadius: 12,
    backgroundColor: INK,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { color: "#000000", fontFamily: "Roobert-Bold", fontSize: 14 },
});
