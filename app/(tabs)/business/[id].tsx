import { ADD_BUSINESS_TAG, CREATE_REVIEW, DELETE_BUSINESS, DELETE_REVIEW, FOLLOW_BUSINESS, UNFOLLOW_BUSINESS, VOTE_ON_TAG } from "@/app/apollo/mutations/app";
import { CAUSE_TAGS, LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { MiniMap } from "@/components/feed/MiniMap";
import { SupportersRow } from "@/components/feed/SupportersRow";
import { Avatar } from "@/components/ui/Avatar";
import { TabHeader } from "@/components/ui/TabHeader";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { CauseTagGroup, groupCauseTags } from "@/constants/causeTagGroups";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useMyLocation } from "@/hooks/useMyLocation";
import { getCityState } from "@/lib/address";
import { getAvatarColor } from "@/lib/avatarColor";
import { boardEntries, boardRanks } from "@/lib/board";
import { isLiveStory, isVideo, thumbnailOf } from "@/lib/proof";
import { weightedRating } from "@/lib/rating";
import { formatTagLabel } from "@/lib/tagName";
import { uniqueSupporters } from "@/lib/supporters";
import { isVerified } from "@/lib/verified";
import { gql } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ArrowLeft, BadgeCheck, Camera, Check, ChevronRight, Map as MapIcon, Play, ShieldCheck, Star, Trash2, X } from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  View,
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const AVATAR_SIZE = 96;

const BUSINESS_QUERY = gql`
  query business($businessId: Int!) {
    me {
      id
    }
    business(businessId: $businessId) {
      id
      name
      avatar
      description
      type
      claimed
      claimedByUserId
      author { id name pfp }
      posts {
        id media title type createdAt
        author { id name pfp }
      }
      location { id latitude longitude address }
      ratings
      checkins { id createdAt user { id name pfp } }
      followersCount
      isFollowingBusiness
      reviews {
        id rating comment createdAt
        user { id name pfp }
      }
      tags {
        id
        status
        confirmCount
        disputeCount
        tag { id name icon }
        myVote { id vote }
      }
    }
  }
`;

// Asked for on its own, so the page still loads on a server that doesn't know `verified` yet.
const REVIEWS_VERIFIED = gql`
  query businessReviewsVerified($businessId: Int!) {
    business(businessId: $businessId) {
      id
      reviews { id verified }
    }
  }
`;

// Word of mouth: proof posts here that came from someone else's post. Asked for
// separately (errors ignored) so the page still loads on a server without it.
const VIA_COUNT = gql`
  query businessViaCount($businessId: Int!) {
    business(businessId: $businessId) {
      id
      viaCheckinsCount
    }
  }
`;

// Every proof post kept on the business page (not only today's). Asked for on
// its own, errors ignored, so the page still loads on an older server.
const PROOF_QUERY = gql`
  query businessProof($businessId: Int!) {
    business(businessId: $businessId) {
      id
      proofPosts(take: 60) { id media mediaType poster createdAt type author { id name pfp } }
    }
  }
`;

interface ProofPost {
  id: string; media?: string | null; mediaType?: string | null; poster?: string | null;
  createdAt?: string | null; type?: string | null; author?: { id: string; name: string; pfp?: string | null } | null;
}


interface Review {
  id: string; rating: number; comment?: string; createdAt: string;
  /** Written by someone who has checked in here; counts in full towards the rating. */
  verified?: boolean;
  user: { id: string; name: string; pfp?: string };
}
interface CauseTagOption {
  id: string; name: string; icon?: string; group: CauseTagGroup;
}
interface BusinessTag {
  id: string;
  status: "PENDING" | "CONFIRMED" | "DISPUTED";
  confirmCount: number;
  disputeCount: number;
  tag: { id: string; name: string; icon?: string };
  myVote?: { id: string; vote: "CONFIRM" | "DISPUTE" } | null;
}
interface Business {
  id: string; name: string; avatar?: string; description?: string; type?: string;
  claimed?: boolean; claimedByUserId?: string;
  author?: { id: string; name: string; pfp?: string };
  posts?: { id: string; title?: string; media?: string; type?: string; createdAt?: string; author?: { id: string; name: string; pfp?: string } }[];
  location: { id: string; latitude: number; longitude: number; address?: string };
  ratings: number; checkins?: { id: string; createdAt: string; user?: { id: string; name: string; pfp?: string | null } | null }[]; followersCount?: number;
  isFollowingBusiness?: boolean; reviews?: Review[];
  tags?: BusinessTag[];
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}


function timeAgo(iso: string, now: number) {
  const s = Math.floor((now - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

interface BoardData {
  leaderboardBusinessesByPoints: { periodPoints: number; business: { id: string; location?: { address?: string | null } | null } }[];
}

/** Proof cards: tall portrait photos (9:16) in a sideways row. */
const PROOF_W = 132;
const PROOF_H = Math.round((PROOF_W * 16) / 11);
const PROOF_GAP = 8;
const PROOF_FACE = 30;

/** Space between review cards in the sideways list. */
const REVIEW_GAP = 8;

export default function BusinessPage() {
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  // Cards stop short of the edge so the next review peeks in and shows the row scrolls.
  const reviewCardW = Math.round(screenW * 0.82);
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const { data, loading, refetch } = useQuery<{ business: Business; me?: { id: string } | null }>(BUSINESS_QUERY, {
    variables: { businessId: id ? parseInt(id, 10) : 0 },
    skip: !id,
    errorPolicy: "all",
  });
  const [followBusiness, { loading: followLoading }] = useMutation(FOLLOW_BUSINESS);
  const [unfollowBusiness, { loading: unfollowLoading }] = useMutation(UNFOLLOW_BUSINESS);
  const [createReview, { loading: reviewLoading }] = useMutation(CREATE_REVIEW);
  const [deleteReview, { loading: deletingReview }] = useMutation(DELETE_REVIEW);
  const [deleteBusiness, { loading: deletingBusiness }] = useMutation(DELETE_BUSINESS);
  const [voteOnTag] = useMutation(VOTE_ON_TAG);
  const [addBusinessTag, { loading: addingTag }] = useMutation(ADD_BUSINESS_TAG);
  const [showTagPicker, setShowTagPicker] = useState(false);
  // Fixed per visit — stories only need hour-level freshness.
  const [now] = useState(() => Date.now());
  const { data: causeTagsData } = useQuery<{ causeTags: CauseTagOption[] }>(CAUSE_TAGS, { skip: !showTagPicker });

  const { data: verifiedData, refetch: refetchVerified } = useQuery<{ business: { reviews: { id: string; verified: boolean }[] } | null }>(
    REVIEWS_VERIFIED,
    { variables: { businessId: id ? parseInt(id, 10) : 0 }, skip: !id, errorPolicy: "ignore" },
  );
  const { data: viaData } = useQuery<{ business: { id: string; viaCheckinsCount: number } | null }>(VIA_COUNT, {
    variables: { businessId: id ? parseInt(id, 10) : 0 },
    skip: !id,
    errorPolicy: "ignore",
  });
  const viaCount = viaData?.business?.viaCheckinsCount ?? 0;
  const { data: proofData, refetch: refetchProof } = useQuery<{ business: { id: string; proofPosts: ProofPost[] } | null }>(PROOF_QUERY, {
    variables: { businessId: id ? parseInt(id, 10) : 0 },
    skip: !id,
    errorPolicy: "ignore",
  });
  // This page stays mounted as a hidden tab, so ask again each time it's shown:
  // new proof (yours, after checking in) appears, and a failed first try recovers.
  useFocusEffect(
    React.useCallback(() => {
      if (id) refetchProof().catch(() => undefined);
    }, [id, refetchProof]),
  );
  const proof = React.useMemo(
    () => (proofData?.business?.proofPosts ?? []).filter((p) => !!thumbnailOf(p)),
    [proofData],
  );
  const verifiedIds = React.useMemo(
    () => new Set((verifiedData?.business?.reviews ?? []).filter((r) => r.verified).map((r) => String(r.id))),
    [verifiedData],
  );
  const business = React.useMemo(
    () =>
      data?.business && {
        ...data.business,
        reviews: data.business.reviews?.map((r) => ({ ...r, verified: verifiedIds.has(String(r.id)) })),
      },
    [data, verifiedIds],
  );

  // This week's place on the board, the same as the Board, Explore and Profile.
  const { city: hereCity } = useMyLocation();
  const { data: boardData } = useQuery<BoardData>(LEADERBOARD_BUSINESSES_BY_POINTS, {
    variables: { period: "7d", take: 100 },
  });
  const rank = React.useMemo(
    () => (id ? boardRanks(boardEntries(boardData?.leaderboardBusinessesByPoints ?? [], hereCity)).get(String(id)) : undefined),
    [boardData, hereCity, id],
  );

  const reviewList = business?.reviews;
  const storedRating = business?.ratings;
  const averageRating = React.useMemo(
    () => (reviewList?.length ? weightedRating(reviewList) : storedRating ?? 0),
    [reviewList, storedRating],
  );

  const handleFollowToggle = async () => {
    if (!id) return;
    Haptics.selectionAsync();
    try {
      if (business?.isFollowingBusiness) {
        await unfollowBusiness({ variables: { businessId: parseInt(id, 10) } });
      } else {
        await followBusiness({ variables: { businessId: parseInt(id, 10) } });
      }
    } catch { }
  };

  const handleCheckIn = () => {
    if (!id) return;
    Haptics.selectionAsync();
    // Every check-in goes through the proof flow: location check + camera.
    router.push({ pathname: "/checkin", params: { businessId: String(id) } });
  };

  const handleVote = async (businessTagId: string, vote: "CONFIRM" | "DISPUTE") => {
    Haptics.selectionAsync();
    try {
      await voteOnTag({ variables: { businessTagId: parseInt(businessTagId, 10), vote } });
      refetch();
    } catch (e: any) {
      alert(e?.message || "Vote failed");
    }
  };

  // Tapping a cause asks whether it really fits this place; the answer is your vote.
  const askVote = (businessTagId: string, label: string, yes: number, no: number) => {
    Haptics.selectionAsync();
    Alert.alert(`#${label}`, `Does this place really stand for this?\n${yes} yes · ${no} no so far`, [
      { text: "Cancel", style: "cancel" },
      { text: "No", style: "destructive", onPress: () => { handleVote(businessTagId, "DISPUTE"); } },
      { text: "Yes", onPress: () => { handleVote(businessTagId, "CONFIRM"); } },
    ]);
  };

  const handleAddTag = async (causeTagId: string) => {
    if (!id) return;
    try {
      await addBusinessTag({ variables: { businessId: parseInt(id, 10), causeTagId: parseInt(causeTagId, 10) } });
      setShowTagPicker(false);
      refetch();
    } catch (e: any) {
      alert(e?.message || "Failed to add tag");
    }
  };

  const handleSubmitReview = async () => {
    if (!id || !comment.trim()) return;
    try {
      // The server recalculates the business's rating.
      await createReview({ variables: { businessId: parseInt(id, 10), rating, comment: comment.trim() } });
      await Promise.all([refetch(), refetchVerified().catch(() => undefined)]);
      setComment(""); setRating(5); setShowReviewForm(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch { }
  };

  const handleDeleteReview = (reviewId: string) => {
    Haptics.selectionAsync();
    Alert.alert("Delete review?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteReview({ variables: { reviewId: parseInt(reviewId, 10) } });
            await Promise.all([refetch(), refetchVerified().catch(() => undefined)]);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (e: any) {
            alert(e?.message || "Failed to delete review");
          }
        },
      },
    ]);
  };

  const handleDeleteBusiness = () => {
    Haptics.selectionAsync();
    Alert.alert("Delete this business?", `${business?.name} will be permanently removed, along with its reviews, posts, and follows. This can't be undone.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteBusiness({ variables: { businessId: parseInt(id!, 10) } });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.back();
          } catch (e: any) {
            alert(e?.message || "Failed to delete business");
          }
        },
      },
    ]);
  };

  const openMaps = async () => {
    if (!business) return;
    const { latitude, longitude, address } = business.location;
    const hasPoint = latitude && longitude && !(latitude === 0 && longitude === 0);
    const q = encodeURIComponent(hasPoint ? business.name : address ?? business.name);
    const url =
      Platform.OS === "ios"
        ? `https://maps.apple.com/?${hasPoint ? `ll=${latitude},${longitude}&` : ""}q=${q}`
        : `https://www.google.com/maps/search/?api=1&query=${hasPoint ? `${latitude},${longitude}` : q}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Couldn't open maps", "Please try again.");
    }
  };

  if (loading && !business) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  if (!business) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <Text style={[styles.notFound, { color: C.txt }]}>Business not found</Text>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.82}>
          <Text style={[styles.seeAllText, { color: C.txt2 }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stories = (business.posts ?? []).filter((p) => isLiveStory(p, now));
  const storyAuthors = Array.from(
    new Map(stories.filter((p) => p.author).map((p) => [p.author!.id, p.author!])).values(),
  );
  const checkinCount = business.checkins?.length ?? 0;
  const supporters = uniqueSupporters(business.checkins);
  const reviews = business.reviews ?? [];
  const confirmedTags = (business.tags ?? []).filter((bt) => bt.status === "CONFIRMED");
  const myUserId = data?.me?.id;
  const isOwner = Boolean(myUserId) && String(myUserId) === String(business.author?.id);
  const cityState = getCityState(business.location?.address ?? undefined);
  const hasPoint = Boolean(business.location?.latitude && business.location?.longitude);
  const following = Boolean(business.isFollowingBusiness);
  const followBusy = followLoading || unfollowLoading;

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: C.bg }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle={C.statusBar} />

      {/* Back on the left; delete for whoever added it on the right. */}
      {/* The same header as every tab, titled with the business's name. */}
      <TabHeader title={business.name.toLowerCase()} dot />
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => { Haptics.selectionAsync(); router.back(); }}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        {/* City and state on the right of the back arrow; tap opens the maps app. */}
        <View style={styles.topRight}>
          {cityState ? (
            <TouchableOpacity onPress={openMaps} activeOpacity={0.82} style={styles.cityRow} accessibilityRole="link">
              <MapIcon size={14} color={C.txt2} strokeWidth={2} />
              <Text style={[styles.city, { color: C.txt2 }]} numberOfLines={1}>{cityState}</Text>
            </TouchableOpacity>
          ) : null}
          {isOwner ? (
            <TouchableOpacity
              onPress={handleDeleteBusiness}
              activeOpacity={0.82}
              disabled={deletingBusiness}
              accessibilityRole="button"
              accessibilityLabel="Delete this business"
              style={[styles.circleBtn, { borderColor: C.border }]}
            >
              {deletingBusiness
                ? <ActivityIndicator color={C.danger} size="small" />
                : <Trash2 size={16} color={C.danger} strokeWidth={2} />}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}>
        {/* Identity: a round picture, blue-ringed while someone's proof is live today (tap for every check-in as a story). */}
        <View style={styles.identity}>
          <View>
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                router.push({ pathname: "/stories/[businessId]", params: { businessId: String(business.id), show: "all" } });
              }}
              disabled={checkinCount === 0}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`See check-ins at ${business.name}`}
              style={[styles.avatarRing, { borderColor: stories.length > 0 ? C.checkin : C.border }]}
            >
              <Avatar uri={business.avatar} name={business.name} size={AVATAR_SIZE} radius={AVATAR_SIZE / 2} color={getAvatarColor(String(business.id))} />
            </TouchableOpacity>
            {/* Check in, floating on the picture's bottom right (blue: check in). */}
            <TouchableOpacity
              onPress={handleCheckIn}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`Check in at ${business.name}`}
              hitSlop={8}
              style={[styles.checkinFab, { backgroundColor: C.checkin, borderColor: C.bg }]}
            >
              <Camera size={17} color={C.onCheckin} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.name, { color: C.txt }]}>
            {business.name}
            {isVerified(business) ? (
              <Text>
                {" "}
                <VerifiedBadge business={business} size={20} />
              </Text>
            ) : null}
          </Text>
          {business.type ? (
            <Text style={[styles.city, styles.typeLine, { color: C.txt2 }]}>{business.type}</Text>
          ) : null}
          {rank ? (
            <View style={[styles.rankPill, { borderColor: C.border }]}>
              <View style={[styles.rankDot, { backgroundColor: C.checkin }]} />
              <Text style={[styles.rankText, { color: C.txt }]}>placed #{rank} this week</Text>
            </View>
          ) : null}
          {business.description ? <Text style={[styles.bio, { color: C.txt }]}>{business.description}</Text> : null}
          {/* What people have confirmed this place stands for (CONFIRMED tags only). */}
          {confirmedTags.length > 0 ? (
            <View style={styles.headTags}>
              {confirmedTags.map((bt) => (
                <View key={bt.id} style={[styles.headTag, { backgroundColor: C.checkin }]}>
                  <Text style={[styles.tagText, { color: C.onCheckin }]} numberOfLines={1}>#{formatTagLabel(bt.tag.name)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <TouchableOpacity
              onPress={handleFollowToggle}
              activeOpacity={0.82}
              disabled={followBusy}
              accessibilityRole="button"
              style={[
                styles.actionBtn,
                following ? [styles.outlined, { borderColor: C.border }] : { backgroundColor: C.accent },
              ]}
            >
              {followBusy ? (
                <ActivityIndicator color={following ? C.txt : C.accentInv} size="small" />
              ) : (
                <Text style={[styles.actionText, { color: following ? C.txt : C.accentInv }]}>
                  {following ? "Following" : "Follow"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Impact: the two numbers that matter big, the rest in one line. */}
        {/* One box, split down the middle. */}
        <View style={[styles.stats, { borderColor: C.border }]}>
          <View style={styles.stat}>
            <Text style={[styles.statNum, { color: C.txt }]}>{fmtNum(checkinCount)}</Text>
            <Text style={[styles.statLabel, { color: C.txt2 }]}>check-ins</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: C.border }]} />
          <View style={styles.stat}>
            <Text style={[styles.statNum, { color: C.txt }]}>{fmtNum(viaCount)}</Text>
            <View style={styles.statLabelRow}>
              <View style={[styles.statDot, { backgroundColor: C.checkin }]} />
              <Text style={[styles.statLabel, { color: C.txt2 }]}>plugged in</Text>
            </View>
          </View>
        </View>
        <Text style={[styles.statLine, { color: C.txt2 }]}>
          <Text style={[styles.statLineNum, { color: C.txt }]}>{fmtNum(business.followersCount ?? 0)}</Text> follower{business.followersCount === 1 ? "" : "s"}
          {"  ·  "}
          <Text style={[styles.statLineNum, { color: C.txt }]}>{storyAuthors.length}</Text> today
          {"  ·  "}
          <Text style={[styles.statLineNum, { color: C.txt }]}>{Number(averageRating).toFixed(1)}</Text> rating
        </Text>

        {/* Supported all time: everyone who ever checked in here, stacked like under proof posts. */}
        <SectionTitle title="Supported all time" />
        {supporters.length === 0 ? (
          <TouchableOpacity onPress={handleCheckIn} activeOpacity={0.82} style={[styles.cta, { borderColor: C.border }]}>
            <Text style={[styles.ctaText, { color: C.txt2 }]}>No one yet, be the first to check in</Text>
          </TouchableOpacity>
        ) : (
          // Tap to play every check-in, newest first.
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              router.push({ pathname: "/stories/[businessId]", params: { businessId: String(business.id), show: "all" } });
            }}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel="See every check-in"
            style={styles.supporters}
          >
            <SupportersRow supporters={supporters} style={styles.supportersRow} />
            <ChevronRight size={16} color={C.txt3} strokeWidth={2} />
          </TouchableOpacity>
        )}

        {/* Proof: every photo people took here, kept for good (Home shows each for 24 h). */}
        {proof.length > 0 ? (
          <>
            <SectionTitle
              title="Proof"
              action={proof.length > 1 ? `See all ${proof.length}` : undefined}
              onAction={() => {
                Haptics.selectionAsync();
                router.push({ pathname: "/stories/[businessId]", params: { businessId: String(business.id), show: "all" } });
              }}
            />
            {/* Tall portrait cards in one sideways row, the poster's face in the top-right corner. */}
            <FlatList
              horizontal
              data={proof}
              keyExtractor={(p) => String(p.id)}
              showsHorizontalScrollIndicator={false}
              snapToInterval={PROOF_W + PROOF_GAP}
              decelerationRate="fast"
              contentContainerStyle={styles.proofRow}
              renderItem={({ item: p }) => {
                const live = isLiveStory(p, now);
                return (
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      router.push({ pathname: "/stories/[businessId]", params: { businessId: String(business.id), show: "all" } });
                    }}
                    activeOpacity={0.82}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Proof from ${p.author?.name ?? "a supporter"}${live ? ", live now" : ""}`}
                    style={[styles.proofCard, { backgroundColor: C.card }]}
                  >
                    <Image source={{ uri: thumbnailOf(p)! }} style={styles.proofImg} resizeMode="cover" />
                    <View style={[styles.proofFace, { borderColor: live ? C.checkin : C.bg }]}>
                      <Avatar
                        uri={p.author?.pfp}
                        name={p.author?.name ?? undefined}
                        size={PROOF_FACE}
                        radius={PROOF_FACE / 2}
                        color={getAvatarColor(String(p.author?.id ?? p.id))}
                      />
                    </View>
                    {isVideo(p) && p.media ? (
                      <View style={styles.proofPlay}>
                        <Play size={16} color={C.txt} fill={C.txt} strokeWidth={0} />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              }}
            />
          </>
        ) : null}

        {/* Causes: community-checked, vote yes or no */}
        <SectionTitle
          title="Causes"
          action={showTagPicker ? "Close" : "Add"}
          onAction={() => { Haptics.selectionAsync(); setShowTagPicker((v) => !v); }}
        />
        {showTagPicker && (
          <View style={styles.picker}>
            {groupCauseTags(
              (causeTagsData?.causeTags ?? []).filter(
                (ct) => !(business.tags ?? []).some((bt) => bt.tag.id === ct.id),
              ),
            ).map(({ group, label, tags }) => (
              <View key={group}>
                <Text style={[styles.pickerGroup, { color: C.txt3 }]}>{label}</Text>
                <View style={styles.chips}>
                  {tags.map((ct) => (
                    <TouchableOpacity
                      key={ct.id}
                      onPress={() => handleAddTag(ct.id)}
                      disabled={addingTag}
                      activeOpacity={0.82}
                      style={[styles.chip, { borderColor: C.border }]}
                    >
                      <Text style={[styles.chipText, { color: C.txt }]}>#{formatTagLabel(ct.name)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
            {(causeTagsData?.causeTags ?? []).length === 0 && (
              <Text style={[styles.empty, { color: C.txt3 }]}>No causes to add yet</Text>
            )}
          </View>
        )}
        {(business.tags ?? []).length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>No causes tagged yet</Text>
        ) : (
          <View style={styles.tagCloud}>
            {(business.tags ?? []).map((bt) => {
              const confirmed = bt.status === "CONFIRMED";
              const disputed = bt.status === "DISPUTED";
              const mine = bt.myVote?.vote;
              const label = formatTagLabel(bt.tag.name);
              return (
                <TouchableOpacity
                  key={bt.id}
                  onPress={() => askVote(bt.id, label, bt.confirmCount, bt.disputeCount)}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel={`#${label}, ${confirmed ? "confirmed" : disputed ? "disputed" : "pending"}. Tap to vote.`}
                  style={[
                    styles.causeTag,
                    confirmed ? { backgroundColor: C.checkin } : [styles.outlined, { borderColor: disputed ? C.danger : C.border }],
                  ]}
                >
                  <Text style={[styles.tagText, { color: disputed ? C.danger : C.txt }]} numberOfLines={1}>#{label}</Text>
                  {mine === "CONFIRM" ? <Check size={13} color={C.txt} strokeWidth={2.5} /> : null}
                  {mine === "DISPUTE" ? <X size={13} color={C.danger} strokeWidth={2.5} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Reviews */}
        <SectionTitle
          title="Reviews"
          action={showReviewForm ? "Cancel" : "Write one"}
          onAction={() => { Haptics.selectionAsync(); setShowReviewForm((v) => !v); }}
        />
        {showReviewForm && (
          <View style={[styles.form, { borderColor: C.border }]}>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setRating(s)} activeOpacity={0.82} style={styles.starBtn} accessibilityLabel={`${s} stars`}>
                  <Star size={26} color={C.gold} fill={s <= rating ? C.gold : "transparent"} strokeWidth={1.5} />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Share your experience…"
              placeholderTextColor={C.txt3}
              style={[styles.input, { color: C.txt, backgroundColor: C.input, borderColor: C.inputBorder }]}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <TouchableOpacity
              onPress={handleSubmitReview}
              activeOpacity={0.82}
              disabled={reviewLoading || !comment.trim()}
              style={[styles.submit, { backgroundColor: C.accent }, (!comment.trim() || reviewLoading) && styles.dim]}
            >
              {reviewLoading
                ? <ActivityIndicator color={C.accentInv} size="small" />
                : <Text style={[styles.actionText, { color: C.accentInv }]}>Post review</Text>}
            </TouchableOpacity>
          </View>
        )}
        {reviews.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>No reviews yet</Text>
        ) : (
          <FlatList
            horizontal
            data={reviews}
            keyExtractor={(review) => String(review.id)}
            showsHorizontalScrollIndicator={false}
            snapToInterval={reviewCardW + REVIEW_GAP}
            decelerationRate="fast"
            contentContainerStyle={styles.reviewList}
            renderItem={({ item: review }) => (
            <TouchableOpacity
              style={[styles.row, styles.reviewRow, { width: reviewCardW, }]}
              activeOpacity={0.82}
              disabled={!(myUserId && String(myUserId) === String(review.user.id)) || deletingReview}
              onLongPress={() => handleDeleteReview(review.id)}
              accessibilityHint={myUserId && String(myUserId) === String(review.user.id) ? "Hold to delete your review" : undefined}
            >
              <View style={styles.reviewHead}>
                <TouchableOpacity
                  onPress={() => { Haptics.selectionAsync(); router.push(`/user/${review.user.id}`); }}
                  activeOpacity={0.82}
                >
                  <Avatar uri={review.user.pfp} name={review.user.name} size={44} radius={12} color={getAvatarColor(String(review.user.id))} />
                </TouchableOpacity>
                <View style={styles.flex}>
                  <View style={styles.reviewName}>
                    <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>{review.user.name}</Text>
                    <View style={[styles.nameDot, { backgroundColor: C.checkin }]} />
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={[styles.rowMeta, styles.inline, { color: C.txt3 }]}>{timeAgo(review.createdAt, now)} ago</Text>
                    {review.verified ? (
                      <View style={styles.verified} accessibilityLabel="Verified visit">
                        <BadgeCheck size={13} color={C.bg} fill={C.txt} strokeWidth={2} />
                        <Text style={[styles.rowMeta, styles.inline, { color: C.txt2 }]}>verified visit</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={[styles.reviewBox, { borderColor: C.border }]}>
                    <View style={styles.reviewStars} accessibilityLabel={`${review.rating} out of 5 stars`}>
                      <Text style={[styles.rowMeta, styles.inline, { color: C.txt }]}>Rating</Text>
                      <View style={styles.starRow}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            size={13}
                            color={n <= review.rating ? C.gold : C.txt4}
                            fill={n <= review.rating ? C.gold : "transparent"}
                            strokeWidth={n <= review.rating ? 0 : 1.5}
                          />
                        ))}
                      </View>
                    </View>
                    {review.comment ? <Text style={[styles.reviewText, { color: C.txt }]}>{review.comment}</Text> : null}
                  </View>
                </View>
              </View>
            </TouchableOpacity>
            )}
          />
        )}

        {/* Location: the same still map tile as proof posts (not a browsable map) and the full address. */}
        {business.location?.address || hasPoint ? (
          <>
            <SectionTitle title="Location" style={styles.afterReviews} />
            <TouchableOpacity
              onPress={openMaps}
              activeOpacity={0.82}
              accessibilityRole="link"
              accessibilityLabel="Open in maps"
              style={[styles.row]}
            >
              {hasPoint ? (
                <MiniMap name={business.name} lat={business.location.latitude} lng={business.location.longitude} size={64} />
              ) : (
                <View style={[styles.mapFallback, { backgroundColor: C.card2 }]}>
                  <MapIcon size={22} color={C.txt2} strokeWidth={2} />
                </View>
              )}
              <View style={styles.flex}>
                <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={2}>
                  {business.location?.address ?? cityState ?? business.name}
                </Text>
                <Text style={[styles.rowMeta, { color: C.txt2 }]}>Get directions</Text>
              </View>
              <ChevronRight size={16} color={C.txt3} strokeWidth={2} />
            </TouchableOpacity>
          </>
        ) : null}

        {/* Who added it, and claiming */}
        <View style={styles.footer}>
          {business.author ? (
            <TouchableOpacity
              onPress={() => { Haptics.selectionAsync(); router.push(`/user/${business.author!.id}`); }}
              activeOpacity={0.82}
              style={styles.footerRow}
            >
              <Avatar uri={business.author.pfp} name={business.author.name} size={22} radius={11} color={getAvatarColor(String(business.author.id))} />
              <Text style={[styles.footerText, { color: C.txt2 }]}>added by {business.author.name}</Text>
            </TouchableOpacity>
          ) : null}
          {business.claimed ? (
            <View style={styles.footerRow}>
              <ShieldCheck size={14} color={C.txt2} strokeWidth={2} />
              <Text style={[styles.footerText, { color: C.txt2 }]}>Claimed by its owner</Text>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => { Haptics.selectionAsync(); router.push(`/claim-business?businessId=${business.id}`); }}
              activeOpacity={0.82}
              style={[styles.claim, { borderColor: C.border }]}
            >
              <ShieldCheck size={14} color={C.txt} strokeWidth={2} />
              <Text style={[styles.claimText, { color: C.txt }]}>Own this business? Claim it</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A section title with the blue dot, as on Profile, Explore and the Board, and an optional link on the right. */
function SectionTitle({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: ViewStyle }) {
  const C = useColors();
  return (
    <View style={[styles.sectionRow, style]}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.section, { color: C.txt }]} numberOfLines={1}>{title}</Text>
      {action && onAction ? (
        <TouchableOpacity onPress={onAction} activeOpacity={0.82} hitSlop={8} style={styles.seeAll}>
          <Text style={[styles.seeAllText, { color: C.txt2 }]}>{action}</Text>
          <ChevronRight size={14} color={C.txt2} strokeWidth={2} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  notFound: { fontFamily: "Roobert-Bold", fontSize: 16, marginBottom: 8 },
  outlined: { borderWidth: StyleSheet.hairlineWidth * 2 },
  dim: { opacity: 0.4 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  topRight: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 10, flexShrink: 1 },
  typeLine: { marginTop: 4 },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: { alignItems: "center", paddingHorizontal: 18 },
  avatarRing: { padding: 4, borderRadius: AVATAR_SIZE / 2 + 7, borderWidth: 3 },
  checkinFab: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontFamily: "Roobert-Bold", fontSize: 26, letterSpacing: -0.8, marginTop: 12, textAlign: "center" },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  city: { flexShrink: 1, fontFamily: "Roobert-Medium", fontSize: 14 },
  headTags: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 12, paddingHorizontal: 18 },
  headTag: { height: 26, paddingHorizontal: 9, borderRadius: 6, justifyContent: "center" },
  bio: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 10 },
  rankPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingHorizontal: 11,
    marginTop: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  rankDot: { width: 7, height: 7, borderRadius: 4 },
  rankText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
  actions: { flexDirection: "row", gap: 8, marginTop: 16 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 42,
    minWidth: 120,
    paddingHorizontal: 20,
    borderRadius: 21,
  },
  actionText: { fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2 },
  stats: {
    flexDirection: "row",
    marginHorizontal: 10,
    marginTop: 22,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  stat: { flex: 1, paddingVertical: 18, paddingHorizontal: 18 },
  statDivider: { width: StyleSheet.hairlineWidth * 2, marginVertical: 16 },
  statNum: { fontFamily: "Roobert-Bold", fontSize: 34, letterSpacing: -1.4 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statDot: { width: 7, height: 7, borderRadius: 4 },
  statLabel: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  statLine: { fontFamily: "Roobert-Medium", fontSize: 13, textAlign: "center", marginTop: 14 },
  statLineNum: { fontFamily: "Roobert-Bold" },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 28, marginBottom: 12 },
  afterReviews: { marginTop: 16 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  reviewName: { flexDirection: "row", alignItems: "center", gap: 6 },
  nameDot: { width: 7, height: 7, borderRadius: 3.5 },
  section: { flexShrink: 1, fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: "auto" },
  seeAllText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  empty: { fontFamily: "Roobert-Regular", fontSize: 13, lineHeight: 19, paddingHorizontal: 18 },
  cta: {
    marginHorizontal: 10,
    height: 50,
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  supporters: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18 },
  supportersRow: { flex: 1, marginTop: 0 },
  proofRow: { paddingHorizontal: 10, gap: PROOF_GAP },
  proofCard: { width: PROOF_W, height: PROOF_H, borderRadius: 18, overflow: "hidden" },
  proofImg: { width: PROOF_W, height: PROOF_H },
  proofFace: { position: "absolute", top: 8, right: 8, borderRadius: PROOF_FACE / 2 + 2, borderWidth: 2 },
  proofPlay: { position: "absolute", left: 10, bottom: 10 },
  picker: { gap: 12, paddingHorizontal: 18, marginBottom: 14 },
  pickerGroup: { fontFamily: "Roobert-SemiBold", fontSize: 12, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { height: 30, paddingHorizontal: 11, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth * 2, justifyContent: "center" },
  chipText: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tagText: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.1 },
  rowName: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  rowMeta: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 12, marginTop: 5 },
  // The row carries the top spacing so the check icon and both texts share one centre line.
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 },
  inline: { marginTop: 0 },
  reviewBox: {
    marginTop: 10,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 20,
    paddingHorizontal: 17,
    paddingVertical: 13,
  },
  reviewStars: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reviewText: { fontFamily: "Roobert-Medium", fontSize: 12, lineHeight: 20, marginTop: 6 },
  starRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  tagCloud: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 18 },
  causeTag: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 11, borderRadius: 8 },
  form: { marginHorizontal: 10, marginBottom: 12, padding: 14, gap: 12, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2 },
  starsRow: { flexDirection: "row", justifyContent: "center", gap: 4 },
  starBtn: { padding: 4 },
  input: {
    minHeight: 96,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: "Roobert-Regular",
    fontSize: 14,
  },
  submit: { height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  reviewRow: { flexDirection: "column", alignItems: "stretch", marginHorizontal: 0, marginBottom: 0 },
  reviewList: { paddingHorizontal: 10, gap: REVIEW_GAP },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  verified: { flexDirection: "row", alignItems: "center", gap: 4 },
  footer: { alignItems: "center", gap: 12, marginTop: 28, paddingHorizontal: 18 },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  footerText: { fontFamily: "Roobert-Medium", fontSize: 13 },
  mapFallback: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  claim: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  claimText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
});
