import { ADD_BUSINESS_TAG, CREATE_REVIEW, DELETE_BUSINESS, DELETE_REVIEW, FOLLOW_BUSINESS, UNFOLLOW_BUSINESS, VOTE_ON_TAG } from "@/app/apollo/mutations/app";
import { CAUSE_TAGS } from "@/app/apollo/queries/general";
import { CauseTagGroup, groupCauseTags } from "@/constants/causeTagGroups";
import { Glass } from "@/components/ui/Glass";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import { isLiveStory } from "@/lib/proof";
import { weightedRating } from "@/lib/rating";
import { formatTagLabel } from "@/lib/tagName";
import { gql } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import * as ExpoLocation from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, BadgeCheck, Camera, Check, Footprints, Plus, ShieldCheck, Star, Trash2, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const MAP_H = 200;
const AVATAR_SIZE = 72;
const AVATAR_RING = 3;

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
      checkins { id }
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
  ratings: number; checkins?: { id: string }[]; followersCount?: number;
  isFollowingBusiness?: boolean; reviews?: Review[];
  tags?: BusinessTag[];
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}


function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function BusinessPin({ uri, name }: { uri?: string; name: string }) {
  const C = useColors();
  return (
    <View style={{ alignItems: "center" }}>
      <View style={[pinStyles.circle, { backgroundColor: C.card, borderColor: C.txt }]}>
        {uri
          ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          : <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 14 }}>{name[0]?.toUpperCase()}</Text>
        }
      </View>
      <View style={[pinStyles.triangle, { borderTopColor: C.txt }]} />
    </View>
  );
}

const pinStyles = StyleSheet.create({
  circle: {
    width: 42, height: 42, borderRadius: 13,
    borderWidth: 2,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
  },
  triangle: {
    width: 0, height: 0,
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 9,
    borderLeftColor: "transparent", borderRightColor: "transparent",
    marginTop: -1,
  },
});

export default function BusinessPage() {
  const insets = useSafeAreaInsets();
  const C = useColors();
  const styles = React.useMemo(() => createStyles(C), [C]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [mapRegion, setMapRegion] = useState<{ latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } | null>(null);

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

  useEffect(() => {
    if (!business) return;
    const { latitude, longitude, address } = business.location;
    if (latitude && longitude && !(latitude === 0 && longitude === 0)) {
      setMapRegion({ latitude, longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 });
    } else if (address) {
      ExpoLocation.geocodeAsync(address)
        .then((r: { latitude: number; longitude: number }[]) => {
          if (r?.[0]) setMapRegion({ latitude: r[0].latitude, longitude: r[0].longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 });
        })
        .catch(() => {});
    }
  }, [business?.location]);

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
    } catch {}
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
    } catch {}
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

  const initial = business?.name?.[0]?.toUpperCase() ?? "?";

  if (loading && !business) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  if (!business) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <StatusBar barStyle={C.statusBar} />
        <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 16, marginBottom: 8 }}>Business not found</Text>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.82}>
          <Text style={{ color: C.accent, fontFamily: "Roobert-SemiBold", fontSize: 14 }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stories = (business.posts ?? []).filter((p) => isLiveStory(p, now));
  const storyAuthors = Array.from(
    new Map(stories.filter((p) => p.author).map((p) => [p.author!.id, p.author!])).values(),
  );
  const checkinCount = business.checkins?.length ?? 0;
  const reviews = business.reviews ?? [];
  const myUserId = data?.me?.id;
  const isOwner = Boolean(myUserId) && String(myUserId) === String(business.author?.id);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle={C.statusBar} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>

        {/* ── Nav bar ───────────────────────────────────────────────────────── */}
        <Glass edgeHighlight={false} radius={0} intensity={65} style={[styles.navBar, { marginTop: insets.top }]}>
          <TouchableOpacity onPress={() => { Haptics.selectionAsync(); router.back(); }} activeOpacity={0.82} style={styles.navBack}>
            <ArrowLeft size={18} color={C.txt} strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.navTitle} numberOfLines={1}>{business.name}</Text>
          <View style={styles.navActions}>
            {isOwner && (
              <TouchableOpacity
                onPress={handleDeleteBusiness}
                activeOpacity={0.82}
                disabled={deletingBusiness}
                style={styles.navDeleteBtn}
              >
                {deletingBusiness
                  ? <ActivityIndicator color={C.danger} size="small" />
                  : <Trash2 size={16} color={C.danger} strokeWidth={2} />
                }
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleCheckIn}
              activeOpacity={0.82}
              style={styles.navCheckinBtn}
            >
              <Text style={styles.navCheckinText}>Check in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleFollowToggle}
              activeOpacity={0.82}
              disabled={followLoading || unfollowLoading}
              style={[styles.navFollowBtn, business.isFollowingBusiness && styles.navFollowBtnFollowing]}
            >
              {followLoading || unfollowLoading
                ? <ActivityIndicator color={business.isFollowingBusiness ? C.txt : C.bg} size="small" />
                : <Text style={[styles.navFollowText, business.isFollowingBusiness && { color: C.txt }]}>
                    {business.isFollowingBusiness ? "Following" : "Follow"}
                  </Text>
              }
            </TouchableOpacity>
          </View>
        </Glass>

        {/* ── Map zone ──────────────────────────────────────────────────────── */}
        <View style={{ position: "relative" }}>
          <View style={{ height: MAP_H + insets.top, borderTopLeftRadius: 40, borderTopRightRadius: 40, overflow: "hidden" }}>
            {mapRegion ? (
              <MapView
                style={StyleSheet.absoluteFill}
                provider={PROVIDER_GOOGLE}
                customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
                initialRegion={mapRegion}
                scrollEnabled={false} zoomEnabled={false} rotateEnabled={false}
                pitchEnabled={false} showsUserLocation={false} showsMyLocationButton={false}
                showsCompass={false} showsBuildings={false} showsTraffic={false}
                moveOnMarkerPress={false}
              >
                <Marker
                  coordinate={{ latitude: mapRegion.latitude, longitude: mapRegion.longitude }}
                  anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}
                >
                  <BusinessPin uri={business.avatar} name={business.name} />
                </Marker>
              </MapView>
            ) : (
              <LinearGradient
                colors={[C.txt4, C.bg]}
                start={{ x: 0.4, y: 0 }} end={{ x: 0.6, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}
          </View>
        </View>

        {/* ── Panel ─────────────────────────────────────────────────────────── */}
        <View style={{ position: "relative" }}>
          <View style={styles.avatarFloater}>
            {/* Tap for every check-in as a story; the ring shows there are some. */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                router.push({ pathname: "/stories/[businessId]", params: { businessId: String(business.id), show: "all" } });
              }}
              disabled={checkinCount === 0}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`See check-ins at ${business.name}`}
              style={[styles.avatarRing, { backgroundColor: checkinCount > 0 ? C.accent : C.bg }]}
            >
              <View style={[styles.avatar, { backgroundColor: C.bg }]}>
                {business.avatar
                  ? <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  : <Text style={styles.avatarInitial}>{initial}</Text>
                }
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.panel}>
            {/* Identity */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 3, backgroundColor: C.accent }} />
              <Text style={styles.name}>{business.name}</Text>
            </View>

            {business.type ? (
              <View style={styles.typePill}>
                <Text style={styles.typeText}>{business.type}</Text>
              </View>
            ) : null}

            {business.description ? <Text style={styles.bio}>{business.description}</Text> : null}

            {/* Author */}
            {business.author ? (
              <TouchableOpacity
                onPress={() => { Haptics.selectionAsync(); router.push(`/user/${business.author!.id}`); }}
                activeOpacity={0.82} style={styles.authorRow}
              >
                {business.author.pfp ? (
                  <Image source={{ uri: business.author.pfp }} style={styles.authorAvatar} resizeMode="cover" />
                ) : (
                  <View style={[styles.authorAvatar, { backgroundColor: C.card2, alignItems: "center", justifyContent: "center" }]}>
                    <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 9 }}>{business.author.name[0]?.toUpperCase()}</Text>
                  </View>
                )}
                <Text style={styles.authorName} numberOfLines={1}>by {business.author.name}</Text>
              </TouchableOpacity>
            ) : null}

            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(business.followersCount ?? 0)}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(storyAuthors.length)}</Text>
                <Text style={styles.statLabel}>Today</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(checkinCount)}</Text>
                <Text style={styles.statLabel}>Check-ins</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{Number(averageRating).toFixed(1)}</Text>
                <Text style={styles.statLabel}>Rating</Text>
              </View>
            </View>

            {business.location?.address ? (
              <Text style={styles.address} numberOfLines={2}>{business.location.address}</Text>
            ) : null}

            {viaCount > 0 ? (
              <View style={styles.viaRow}>
                <Footprints size={13} color={C.checkin} strokeWidth={2.2} />
                <Text style={styles.viaText}>
                  {viaCount} {viaCount === 1 ? "person" : "people"} came here from someone&apos;s post
                </Text>
              </View>
            ) : null}

            {business.claimed ? (
              <View style={styles.claimedPill}>
                <ShieldCheck size={12} color={C.txt} strokeWidth={2} />
                <Text style={styles.claimedText}>Claimed by owner</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => { Haptics.selectionAsync(); router.push(`/claim-business?businessId=${business.id}` as any); }}
                activeOpacity={0.82}
                style={styles.claimPill}
              >
                <ShieldCheck size={12} color={C.accent} strokeWidth={2} />
                <Text style={styles.claimText}>Claim this business</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Supported today: live proof stories ─────────────────────────── */}
          <View style={[styles.section, { marginTop: 16 }]}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Supported today</Text>
            </View>
            {storyAuthors.length === 0 ? (
              <TouchableOpacity onPress={handleCheckIn} activeOpacity={0.82} style={styles.storyEmpty}>
                <Camera size={16} color={C.txt} strokeWidth={1.8} />
                <Text style={styles.storyEmptyText}>No proof yet today — be the first</Text>
              </TouchableOpacity>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRow}>
                {storyAuthors.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    activeOpacity={0.82}
                    onPress={() => { Haptics.selectionAsync(); router.push(`/stories/${business.id}`); }}
                    style={styles.storyItem}
                  >
                    <View style={styles.storyRing}>
                      <View style={[styles.storyAvatar, { backgroundColor: C.card2 }]}>
                        {a.pfp
                          ? <Image source={{ uri: a.pfp }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                          : <Text style={styles.storyInitial}>{a.name[0]?.toUpperCase()}</Text>}
                      </View>
                    </View>
                    <Text style={styles.storyName} numberOfLines={1}>{a.name.split(" ")[0]}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>

          {/* ── Cause tags ────────────────────────────────────────────────────── */}
          <View style={[styles.section, { marginTop: 16 }]}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Causes</Text>
              <TouchableOpacity
                onPress={() => { Haptics.selectionAsync(); setShowTagPicker((v) => !v); }}
                activeOpacity={0.82}
                style={styles.addTagBtn}
              >
                <Plus size={13} color={C.accent} strokeWidth={2.5} />
                <Text style={styles.addTagText}>Add</Text>
              </TouchableOpacity>
            </View>

            {showTagPicker && (
              <View style={styles.tagPicker}>
                {groupCauseTags(
                  (causeTagsData?.causeTags ?? []).filter(
                    (ct) => !(business.tags ?? []).some((bt) => bt.tag.id === ct.id),
                  ),
                ).map(({ group, label, tags }) => (
                  <View key={group}>
                    <Text style={styles.tagPickerGroupLabel}>{label}</Text>
                    {tags.map((ct) => (
                      <TouchableOpacity
                        key={ct.id}
                        onPress={() => handleAddTag(ct.id)}
                        disabled={addingTag}
                        activeOpacity={0.82}
                        style={styles.tagPickerRow}
                      >
                        <Text style={styles.tagPickerText}>{ct.icon ? `${ct.icon} ` : ""}{formatTagLabel(ct.name)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ))}
                {(causeTagsData?.causeTags ?? []).length === 0 && (
                  <Text style={styles.emptyText}>No cause tags available yet</Text>
                )}
              </View>
            )}

            {(business.tags ?? []).length === 0 ? (
              <Text style={styles.emptyText}>No causes tagged yet</Text>
            ) : (
              <View style={{ gap: 8 }}>
                {(business.tags ?? []).map((bt) => {
                  const statusColor =
                    bt.status === "CONFIRMED" ? C.txt : bt.status === "DISPUTED" ? C.danger : C.txt3;
                  return (
                    <View key={bt.id} style={styles.tagRow}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <View style={[styles.tagStatusDot, { backgroundColor: statusColor }]} />
                          <Text style={styles.tagName}>{bt.tag.icon ? `${bt.tag.icon} ` : ""}{formatTagLabel(bt.tag.name)}</Text>
                        </View>
                        <Text style={styles.tagMeta}>
                          {bt.status === "CONFIRMED" ? "Confirmed" : bt.status === "DISPUTED" ? "Disputed" : "Pending"} · {bt.confirmCount} confirm{bt.confirmCount !== 1 ? "s" : ""} · {bt.disputeCount} dispute{bt.disputeCount !== 1 ? "s" : ""}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => handleVote(bt.id, "CONFIRM")}
                          activeOpacity={0.82}
                          style={[styles.voteBtn, bt.myVote?.vote === "CONFIRM" && styles.voteBtnConfirmActive]}
                        >
                          <Check size={14} color={bt.myVote?.vote === "CONFIRM" ? C.bg : C.txt} strokeWidth={2.5} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleVote(bt.id, "DISPUTE")}
                          activeOpacity={0.82}
                          style={[styles.voteBtn, bt.myVote?.vote === "DISPUTE" && styles.voteBtnDisputeActive]}
                        >
                          <X size={14} color={bt.myVote?.vote === "DISPUTE" ? C.bg : C.danger} strokeWidth={2.5} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* ── Review button + form ─────────────────────────────────────────── */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={() => { Haptics.selectionAsync(); setShowReviewForm((v) => !v); }}
              activeOpacity={0.82} style={styles.reviewToggleBtn}
            >
              <Text style={styles.reviewToggleText}>{showReviewForm ? "Cancel" : "Write a Review"}</Text>
            </TouchableOpacity>
          </View>

          {showReviewForm && (
            <View style={[styles.section, { marginTop: 12 }]}>
              <View style={styles.reviewForm}>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <TouchableOpacity key={s} onPress={() => setRating(s)} activeOpacity={0.82} style={{ padding: 4 }}>
                      <Star size={24} color="#FFD700" fill={s <= rating ? "#FFD700" : "transparent"} strokeWidth={1.5} />
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  value={comment} onChangeText={setComment}
                  placeholder="Share your experience…"
                  placeholderTextColor={C.txt3}
                  style={styles.reviewInput}
                  multiline numberOfLines={4} textAlignVertical="top"
                />
                <TouchableOpacity
                  onPress={handleSubmitReview}
                  activeOpacity={0.82}
                  disabled={reviewLoading || !comment.trim()}
                  style={[styles.submitBtn, (!comment.trim() || reviewLoading) && { opacity: 0.4 }]}
                >
                  {reviewLoading
                    ? <ActivityIndicator color={C.bg} size="small" />
                    : <Text style={styles.submitBtnText}>Submit Review</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={[styles.section, { marginTop: 20 }]}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Reviews</Text>
            </View>
          </View>

          {/* ── Reviews ─────────────────────────────────────────────────────── */}
          <View style={[styles.section, { gap: 10 }]}>
            {reviews.length === 0 ? (
              <Text style={styles.emptyText}>No reviews yet</Text>
            ) : (
              reviews.map((review) => {
                const stars = Math.max(1, Math.round(Number(review.rating)));
                return (
                  <View key={review.id} style={styles.reviewCard}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
                      {review.user.pfp ? (
                        <Image source={{ uri: review.user.pfp }} style={styles.reviewAvatar} resizeMode="cover" />
                      ) : (
                        <View style={[styles.reviewAvatar, { backgroundColor: C.card2, alignItems: "center", justifyContent: "center" }]}>
                          <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 11 }}>{review.user.name[0]?.toUpperCase()}</Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reviewUser}>{review.user.name}</Text>
                        <View style={styles.reviewMeta}>
                          <Text style={styles.reviewTime}>{timeAgo(review.createdAt)} ago</Text>
                          {review.verified ? (
                            <View style={styles.verified} accessibilityLabel="Verified visit">
                              <BadgeCheck size={12} color={C.bg} fill={C.txt} strokeWidth={2} />
                              <Text style={styles.verifiedText}>verified visit</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.ratingPill}>
                        {Array.from({ length: stars }).map((_, i) => (
                          <Star key={i} size={10} color="#FFD700" fill="#FFD700" strokeWidth={0} />
                        ))}
                        <Text style={styles.ratingNum}>{review.rating}</Text>
                      </View>
                      {myUserId && String(myUserId) === String(review.user.id) && (
                        <TouchableOpacity
                          onPress={() => handleDeleteReview(review.id)}
                          activeOpacity={0.82}
                          disabled={deletingReview}
                          style={styles.reviewDeleteBtn}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Trash2 size={14} color={C.danger} strokeWidth={2} />
                        </TouchableOpacity>
                      )}
                    </View>
                    {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
                  </View>
                );
              })
            )}
          </View>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(C: ReturnType<typeof useColors>) {
  return StyleSheet.create({
  storyEmpty: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, borderStyle: "dashed",
  },
  storyEmptyText: { color: C.txt2, fontFamily: "Roobert-Medium", fontSize: 13 },
  storyRow: { gap: 12 },
  storyItem: { alignItems: "center", gap: 5, width: 60 },
  storyRing: {
    width: 58, height: 58, borderRadius: 19, borderWidth: 2, borderColor: C.checkin,
    alignItems: "center", justifyContent: "center",
  },
  storyAvatar: {
    width: 50, height: 50, borderRadius: 16, overflow: "hidden",
    alignItems: "center", justifyContent: "center",
  },
  storyInitial: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 18 },
  storyName: { color: C.txt2, fontFamily: "Roobert-Medium", fontSize: 11 },
  navBar: {
    paddingBottom: 12, paddingHorizontal: 16,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderBottomRightRadius: 20, borderBottomLeftRadius: 20,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
  },
  navBack: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: C.card,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    alignItems: "center", justifyContent: "center",
  },
  navTitle: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 17,
    letterSpacing: -0.4, flex: 1, textAlign: "center", marginHorizontal: 10,
  },
  navActions: {
    flexDirection: "row", alignItems: "center", gap: 8,
  },
  navDeleteBtn: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: "rgba(255,69,58,0.12)",
    alignItems: "center", justifyContent: "center",
  },
  // Solid high-contrast CTA — accent is white on dark / black on light.
  navFollowBtn: {
    height: 44, paddingHorizontal: 16, borderRadius: 12,
    backgroundColor: C.accent, alignItems: "center", justifyContent: "center",
  },
  navFollowBtnFollowing: {
    backgroundColor: "transparent", borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  navFollowText: {
    color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 12, letterSpacing: -0.2,
  },
  navCheckinBtn: {
    height: 44, paddingHorizontal: 14, borderRadius: 12,
    backgroundColor: C.accent, alignItems: "center", justifyContent: "center",
  },
  navCheckinBtnSuccess: {
    backgroundColor: C.txt,
  },
  navCheckinText: {
    color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 12, letterSpacing: -0.2,
  },
  avatarFloater: {
    position: "absolute", top: -AVATAR_SIZE - AVATAR_RING,
    left: 0, right: 0, alignItems: "center", zIndex: 10,
  },
  avatarRing: { padding: AVATAR_RING, borderRadius: Math.round(AVATAR_SIZE * 0.32) + AVATAR_RING },
  avatar: {
    width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: Math.round(AVATAR_SIZE * 0.32),
    overflow: "hidden", alignItems: "center", justifyContent: "center",
    borderWidth: 5, borderColor: C.bg,
  },
  avatarInitial: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 32 },
  panel: {
    marginTop: -42, borderRadius: 28, backgroundColor: C.bg,
    paddingTop: AVATAR_SIZE / 2 + 12, paddingBottom: 22, overflow: "hidden",
  },
  name: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 22,
    letterSpacing: -0.5, textAlign: "center",
  },
  typePill: {
    alignSelf: "center", marginTop: 8,
    paddingHorizontal: 13, paddingVertical: 7,
    borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  typeText: {
    color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 10, letterSpacing: -0.1,
  },
  bio: {
    color: C.txt, fontFamily: "Roobert-Medium", fontSize: 12.5,
    lineHeight: 19, textAlign: "center", paddingHorizontal: 24, marginTop: 8,
  },
  authorRow: {
    flexDirection: "row", alignItems: "center", alignSelf: "center",
    gap: 6, marginTop: 10, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  authorAvatar: {
    width: 18, height: 18, borderRadius: 6, overflow: "hidden",
  },
  authorName: {
    color: C.txt2, fontFamily: "Roobert-SemiBold",
    fontSize: 11, maxWidth: 160,
  },
  statsRow: {
    flexDirection: "row", marginHorizontal: 48, marginTop: 20,
    borderRadius: 14, overflow: "hidden",
  },
  statItem: { flex: 1, alignItems: "center", paddingVertical: 14, gap: 1.5 },
  statNum: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.5 },
  statLabel: { color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 11, letterSpacing: 0.1 },
  statDivider: { marginVertical: 10 },
  address: {
    color: C.txt3, fontFamily: "Roobert-Regular",
    fontSize: 11, textAlign: "center", paddingHorizontal: 28, marginTop: 10,
  },
  viaRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 8,
  },
  viaText: { color: C.txt2, fontFamily: "Roobert-Medium", fontSize: 12 },
  claimedPill: {
    flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "center",
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18,
    backgroundColor: C.pill,
  },
  claimedText: { color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 11 },
  claimPill: {
    flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "center",
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18,
    backgroundColor: C.pill,
  },
  claimText: { color: C.accent, fontFamily: "Roobert-SemiBold", fontSize: 11 },
  addTagBtn: {
    flexDirection: "row", alignItems: "center", gap: 3,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14,
    backgroundColor: C.pill,
  },
  addTagText: { color: C.accent, fontFamily: "Roobert-Bold", fontSize: 12 },
  tagPicker: {
    backgroundColor: C.card, borderRadius: 14, marginBottom: 10, overflow: "hidden",
  },
  tagPickerRow: {
    paddingHorizontal: 14, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
  },
  tagPickerGroupLabel: {
    color: C.txt3, fontFamily: "Roobert-SemiBold", fontSize: 10,
    textTransform: "uppercase", letterSpacing: 0.4,
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4,
  },
  tagPickerText: { color: C.txt, fontFamily: "Roobert-Medium", fontSize: 13 },
  tagRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.card, borderRadius: 14, padding: 12,
  },
  tagStatusDot: { width: 6, height: 6, borderRadius: 2 },
  tagName: { color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 13 },
  tagMeta: { color: C.txt2, fontFamily: "Roobert-Regular", fontSize: 11, marginTop: 3 },
  voteBtn: {
    width: 44, height: 44, borderRadius: 14,
    alignItems: "center", justifyContent: "center",
    backgroundColor: C.pill,
  },
  voteBtnConfirmActive: { backgroundColor: C.txt },
  voteBtnDisputeActive: { backgroundColor: C.danger },
  section: { marginTop: 10, marginHorizontal: 12 },
  sectionHeader: {
    flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", marginBottom: 10,
  },
  sectionTitle: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.4,
  },
  emptyText: {
    color: C.txt3, fontFamily: "Roobert-Regular",
    fontSize: 13, paddingVertical: 16,
  },
  reviewToggleBtn: {
    alignSelf: "center", height: 40, paddingHorizontal: 28,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    alignItems: "center", justifyContent: "center",
  },
  reviewToggleText: {
    color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 13,
  },
  reviewForm: {
    backgroundColor: C.card, borderRadius: 20, padding: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  starsRow: { flexDirection: "row", gap: 4, marginBottom: 12 },
  reviewInput: {
    backgroundColor: C.card, borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    color: C.txt, fontFamily: "Roobert-Regular", fontSize: 13,
    padding: 12, minHeight: 90,
  },
  // Paired with navFollowBtn — same high-contrast CTA treatment.
  submitBtn: {
    marginTop: 12, height: 44, borderRadius: 12,
    backgroundColor: C.accent, alignItems: "center", justifyContent: "center",
  },
  submitBtnText: { color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 14 },
  reviewCard: {
    backgroundColor: C.card, borderRadius: 16, padding: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  reviewAvatar: { width: 32, height: 32, borderRadius: 10, overflow: "hidden" },
  reviewUser: {
    color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.2,
  },
  reviewMeta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  verified: { flexDirection: "row", alignItems: "center", gap: 3 },
  verifiedText: { color: C.txt, fontFamily: "Roobert-SemiBold", fontSize: 11 },
  reviewTime: {
    color: C.txt3, fontFamily: "Roobert-Regular", fontSize: 11, marginTop: 1,
  },
  // Gold rating treatment — intentionally fixed regardless of theme.
  ratingPill: {
    flexDirection: "row", alignItems: "center", gap: 3,
    backgroundColor: C.pill, borderRadius: 8,
    paddingHorizontal: 7, paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
  },
  ratingNum: { color: "#FFD700", fontFamily: "Roobert-Bold", fontSize: 10, marginLeft: 2 },
  reviewDeleteBtn: {
    marginLeft: 8, width: 26, height: 26, borderRadius: 8,
    alignItems: "center", justifyContent: "center",
  },
  reviewComment: {
    color: C.txt2, fontFamily: "Roobert-Regular", fontSize: 13, lineHeight: 19,
  },
  });
}
