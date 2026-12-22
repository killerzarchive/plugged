import { ProofVideo } from "@/components/feed/ProofVideo";
import { allCheckinSlides, photoSlides, ProofPostVia } from "@/lib/checkinSlides";
import { Avatar } from "@/components/ui/Avatar";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { getAvatarColor } from "@/lib/avatarColor";
import { isVideo, MAX_VIDEO_S, storyHoursLeft, thumbnailOf, VIA_WINDOW_MS } from "@/lib/proof";
import { timeAgo } from "@/lib/time";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, X } from "lucide-react-native";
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
        via { id media mediaType poster author { id name pfp } }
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
        via { id media mediaType poster author { id name pfp } }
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
  const C = useColors();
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
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  if (!story || !data?.business) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle="light-content" />
        <Text style={[styles.emptyTitle, { color: C.txt }]}>{showAll ? "No check-ins yet" : "No stories right now"}</Text>
        <Text style={[styles.emptySub, { color: C.txt2 }]}>
          {showAll ? "Be the first to support this business." : "Stories leave Home after 24 hours. Older proof is on the business page."}
        </Text>
        <TouchableOpacity onPress={close} activeOpacity={0.82} style={[styles.emptyBtn, { backgroundColor: C.accent }]}>
          <Text style={[styles.emptyBtnText, { color: C.accentInv }]}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const author = story.author;
  const live = !!story.media && storyHoursLeft(story.createdAt, now) > 0;
  // "plug in" credits this post, which the server accepts for 72 h.
  const canPlugIn = !!story.postId && now - new Date(story.createdAt).getTime() < VIA_WINDOW_MS;
  const biz = data.business;
  const place = getCityState(biz.location?.address ?? undefined) ?? biz.location?.address ?? null;

  const plugIn = () => {
    if (!story.postId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/checkin",
      params: {
        businessId: String(biz.id),
        viaPostId: story.postId,
        viaName: author?.name ?? "",
        viaMedia: thumbnailOf(story) ?? "",
      },
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top: progress bars (blue: proof) + who posted it */}
      <View style={styles.top}>
        <View style={[styles.bars, stories.length > 15 && styles.barsTight]}>
          {stories.map((s, i) => (
            <View key={s.id} style={[styles.barTrack, { backgroundColor: C.txt4 }]}>
              {i < index && <View style={[styles.barFill, styles.barFull, { backgroundColor: C.txt }]} />}
              {i === index && <Animated.View style={[styles.barFill, { backgroundColor: C.checkin }, barStyle]} />}
            </View>
          ))}
        </View>
        <View style={styles.authorRow}>
          <TouchableOpacity
            style={styles.authorTap}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={`Open ${author?.name ?? "their"} profile`}
            onPress={() => {
              if (author?.id) router.push(`/user/${author.id}`);
            }}
          >
            <View style={[styles.ring, { borderColor: live ? C.checkin : "transparent" }]}>
              <Avatar
                uri={author?.pfp}
                name={author?.name}
                size={38}
                radius={19}
                color={getAvatarColor(String(author?.id ?? ""))}
              />
            </View>
            <View style={styles.authorText}>
              <Text style={[styles.authorName, { color: C.txt }]} numberOfLines={1}>{author?.name ?? "Someone"}</Text>
              <View style={styles.metaRow}>
                {live ? <View style={[styles.dot, { backgroundColor: C.checkin }]} /> : null}
                <Text style={[styles.authorMeta, { color: C.txt2 }]} numberOfLines={1}>
                  {timeAgo(story.createdAt, now)} ago
                  {live ? ` · live for ${storyHoursLeft(story.createdAt, now)}h` : ""}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={close}
            activeOpacity={0.82}
            accessibilityLabel="Close"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={[styles.closeBtn, { borderColor: C.border }]}
          >
            <X size={18} color={C.txt} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>
      </View>

      {/* The proof, with the business inset and "plug in" on top */}
      <View style={[styles.card, { backgroundColor: C.card }]}>
        {story.media && isVideo(story) ? (
          <ProofVideo key={story.id} uri={story.media} poster={story.poster} active muted={false} />
        ) : story.media ? (
          <Image source={{ uri: story.media }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={styles.noPhoto}>
            <Avatar
              uri={author?.pfp}
              name={author?.name}
              size={BIG_AVATAR}
              radius={BIG_AVATAR / 2}
              color={getAvatarColor(String(author?.id ?? ""))}
              style={styles.bigAvatar}
            />
            <Text style={[styles.noPhotoTitle, { color: C.txt }]}>{author?.name ?? "Someone"} checked in</Text>
            <Text style={[styles.noPhotoDate, { color: C.txt2 }]}>
              {new Date(story.createdAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            </Text>
          </View>
        )}
        <View style={styles.tapRow}>
          <Pressable style={styles.tapPrev} onPress={prev} accessibilityLabel="Previous" />
          <Pressable style={styles.tapNext} onPress={next} accessibilityLabel="Next" />
        </View>
        {/* Plugged in by someone else: the proof they posted (the one that brought
            this person in) in the bottom-right corner; their face if it's gone. */}
        {story.via?.author ? (
          <TouchableOpacity
            onPress={() => {
              if (story.via?.author?.id) router.push(`/user/${story.via.author.id}`);
            }}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={`Plugged in by ${story.via.author.name}`}
            style={styles.via}
          >
            <View style={[styles.viaLabel, { backgroundColor: C.shadow }]}>
              <Text style={[styles.viaLabelText, { color: C.txt }]} numberOfLines={1}>
                plugged in by {story.via.author.name.trim().split(/\s+/)[0]}
              </Text>
            </View>
            {thumbnailOf(story.via) ? (
              <View style={[styles.viaProof, { borderColor: C.checkin, backgroundColor: C.card }]}>
                <Image source={{ uri: thumbnailOf(story.via)! }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </View>
            ) : (
              <View style={[styles.viaRing, { borderColor: C.checkin, backgroundColor: C.bg }]}>
                <Avatar
                  uri={story.via.author.pfp}
                  name={story.via.author.name}
                  size={VIA_AVATAR}
                  radius={VIA_AVATAR / 2}
                  color={getAvatarColor(String(story.via.author.id))}
                />
              </View>
            )}
          </TouchableOpacity>
        ) : null}
        <View style={[styles.inset, { borderColor: C.bg }]} pointerEvents="none">
          <Avatar uri={biz.avatar} name={biz.name} size={INSET} radius={INSET / 2} color={getAvatarColor(String(biz.id))} />
        </View>
        {canPlugIn ? (
          <TouchableOpacity
            onPress={plugIn}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={`Plug in: check in at ${biz.name}`}
            style={[styles.plugIn, { backgroundColor: C.checkin }]}
          >
            <Text style={[styles.plugInText, { color: C.onCheckin }]}>plug in</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* The business → its page */}
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={() => {
          Haptics.selectionAsync();
          router.replace(`/business/${biz.id}`);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Open ${biz.name}`}
        style={[styles.pin, { }]}
      >
        <Avatar uri={biz.avatar} name={biz.name} size={40} radius={20} color={getAvatarColor(String(biz.id))} />
        <View style={styles.pinText}>
          <View style={styles.nameRow}>
            <Text style={[styles.pinName, { color: C.txt }]} numberOfLines={1}>{biz.name}</Text>
            <View style={[styles.dot, { backgroundColor: C.checkin }]} />
          </View>
          {place ? (
            <Text style={[styles.pinAddr, styles.pinAddrGap, { color: C.txt }]} numberOfLines={1}>{place}</Text>
          ) : null}
        </View>
        <View style={[styles.pinGo, { backgroundColor: C.accent }]}>
          <ChevronRight size={16} color={C.accentInv} strokeWidth={4} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const INSET = 56;
const VIA_AVATAR = 48;
const BIG_AVATAR = 144;

const styles = StyleSheet.create({
  root: { flex: 1, gap: 12 },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  top: { paddingHorizontal: 14, gap: 12 },
  bars: { flexDirection: "row", gap: 4 },
  barsTight: { gap: 2 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, overflow: "hidden" },
  barFill: { height: "100%" },
  barFull: { width: "100%" },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  authorTap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  ring: { padding: 2, borderRadius: 23, borderWidth: 2 },
  authorText: { flex: 1 },
  authorName: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  authorMeta: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 12 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    flex: 1,
    marginHorizontal: 8,
    borderRadius: layout.cardRadiusLg,
    overflow: "hidden",
  },
  noPhoto: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24 },
  bigAvatar: { marginBottom: 20 },
  noPhotoTitle: { fontFamily: "Roobert-Bold", fontSize: 24, letterSpacing: -0.6, textAlign: "center" },
  noPhotoDate: { fontFamily: "Roobert-Medium", fontSize: 15, marginTop: 6 },
  tapRow: { ...StyleSheet.absoluteFill, flexDirection: "row" },
  via: { position: "absolute", right: 14, bottom: 14, maxWidth: "80%", flexDirection: "row", alignItems: "flex-end", gap: 8 },
  viaLabel: { flexShrink: 1, height: 28, paddingHorizontal: 11, borderRadius: 14, justifyContent: "center" },
  viaLabelText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
  viaProof: { width: 72, height: 96, borderRadius: 16, borderWidth: 3, overflow: "hidden" },
  viaRing: { padding: 2, borderRadius: VIA_AVATAR / 2 + 5, borderWidth: 3 },
  tapPrev: { flex: 1 },
  tapNext: { flex: 2 },
  inset: {
    position: "absolute",
    top: 14,
    left: 14,
    borderRadius: INSET / 2 + 3,
    borderWidth: 3,
    overflow: "hidden",
  },
  plugIn: {
    position: "absolute",
    top: 28,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 25,
  },
  plugInText: { fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2 },
  pin: {
    marginHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  pinText: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pinAddrGap: { marginTop: 3 },
  pinGo: { padding: 6, borderRadius: 10 },
  pinName: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  pinAddr: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 12 },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.5 },
  emptySub: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 6 },
  emptyBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { fontFamily: "Roobert-Bold", fontSize: 14 },
});
