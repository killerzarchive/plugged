import { FOLLOW_BUSINESS, UNFOLLOW_BUSINESS } from "@/app/apollo/mutations/app";
import { MiniMap } from "@/components/feed/MiniMap";
import { CardBusiness } from "@/components/explore/BusinessCard";
import { Avatar } from "@/components/ui/Avatar";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { formatDistance } from "@/lib/proof";
import { uniqueSupporters } from "@/lib/supporters";
import { formatTagLabel } from "@/lib/tagName";
import { timeAgo } from "@/lib/time";
import { useMutation } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Heart, Share as ShareIcon, Tag } from "lucide-react-native";
import React, { useMemo } from "react";
import { Alert, Image, Share, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface ProofPostData {
  id: string;
  media: string;
  createdAt: string;
  author?: { id: string; name: string; pfp?: string | null } | null;
  business: CardBusiness & { isFollowingBusiness?: boolean | null };
  /** Distance from the viewer, if known. */
  meters?: number | null;
  /** Where the business is, if known. Shows the mini map. */
  coords?: { lat: number; lng: number } | null;
}

export interface ProofPostProps {
  post: ProofPostData;
  now: number;
  style?: ViewStyle;
}

// Controls sit on the photo itself, so these stay the same in both themes.
const ON_PHOTO_BG = "#FFFFFF";
const ON_PHOTO_INK = "#111111";
const SCRIM = ["rgba(0,0,0,0)", "rgba(0,0,0,0.62)"] as const;

const FACES = 3;

/**
 * One proof check-in: a large rounded photo carrying the cause, save and share
 * buttons and who took it, with the business details and supporters underneath.
 *
 * @example <ProofPost post={p} now={Date.now()} />
 */
export function ProofPost({ post, now, style }: ProofPostProps) {
  const C = useColors();
  const { author, business } = post;
  const [follow, { loading: following }] = useMutation(FOLLOW_BUSINESS);
  const [unfollow, { loading: unfollowing }] = useMutation(UNFOLLOW_BUSINESS);
  const supporters = useMemo(() => uniqueSupporters(business.checkins), [business.checkins]);

  const cause = (business.tags ?? []).find((t) => t.status !== "DISPUTED");
  const saved = !!business.isFollowingBusiness;
  const place = getCityState(business.location?.address ?? undefined);
  const details = [
    post.meters != null ? formatDistance(post.meters) : null,
    business.type?.find((t) => !!t?.trim()),
  ].filter(Boolean);

  const openBusiness = () => router.push(`/business/${business.id}`);

  async function toggleSaved() {
    Haptics.selectionAsync();
    try {
      // The response carries the new follow state, which updates the cache.
      await (saved ? unfollow : follow)({ variables: { businessId: parseInt(String(business.id), 10) } });
    } catch {
      Alert.alert("Couldn't save", "Please try again.");
    }
  }

  async function share() {
    Haptics.selectionAsync();
    try {
      const where = business.location?.address ? `\n${business.location.address}` : "";
      await Share.share({ message: `${author?.name ?? "Someone"} supported ${business.name} on Plugged.${where}` });
    } catch {
      Alert.alert("Couldn't share", "Please try again.");
    }
  }

  return (
    <View style={[styles.post, style]}>
      <View style={[styles.photo, { backgroundColor: C.card2 }]}>
        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            router.push(`/stories/${business.id}`);
          }}
          activeOpacity={0.9}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Proof photo from ${business.name}`}
          style={StyleSheet.absoluteFill}
        >
          <Image source={{ uri: post.media }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={SCRIM} style={styles.scrim} />
        </TouchableOpacity>

        <View style={styles.top} pointerEvents="box-none">
          {cause ? (
            <View style={styles.cause}>
              <Tag size={13} color={ON_PHOTO_INK} strokeWidth={2.2} />
              <Text style={styles.causeText} numberOfLines={1}>{formatTagLabel(cause.tag.name)}</Text>
            </View>
          ) : (
            <View />
          )}
          <View style={styles.actions}>
            <TouchableOpacity
              onPress={share}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Share"
              style={styles.round}
            >
              <ShareIcon size={18} color={ON_PHOTO_INK} strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={toggleSaved}
              disabled={following || unfollowing}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={saved ? `Unfollow ${business.name}` : `Follow ${business.name}`}
              accessibilityState={{ selected: saved }}
              style={styles.round}
            >
              <Heart size={18} color={ON_PHOTO_INK} fill={saved ? ON_PHOTO_INK : "none"} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.bottom} pointerEvents="box-none">
          <TouchableOpacity
            onPress={() => author && router.push(`/user/${author.id}`)}
            disabled={!author}
            activeOpacity={0.82}
            style={styles.author}
          >
            <Avatar uri={author?.pfp} name={author?.name} size={38} />
            <View style={styles.authorText}>
              <Text style={styles.authorKicker}>SUPPORTED BY</Text>
              <Text style={styles.authorName} numberOfLines={1}>
                {author?.name ?? "Someone"}
                <Text style={styles.authorTime}>{`  ${timeAgo(post.createdAt, now)}`}</Text>
              </Text>
            </View>
          </TouchableOpacity>
          {post.coords ? <MiniMap name={business.name} lat={post.coords.lat} lng={post.coords.lng} /> : null}
        </View>
      </View>

      <TouchableOpacity onPress={openBusiness} activeOpacity={0.82} style={styles.info}>
        <View style={styles.heading}>
          <View style={styles.headingText}>
            <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
            {place ? <Text style={[styles.meta, { color: C.txt2 }]} numberOfLines={1}>{place}</Text> : null}
            {details.length > 0 && (
              <Text style={[styles.meta, { color: C.txt2 }]} numberOfLines={1}>{details.join("  ·  ")}</Text>
            )}
          </View>
          {business.avatar ? <Avatar uri={business.avatar} name={business.name} size={46} /> : null}
        </View>
        {supporters.length > 0 && (
          <View style={styles.supporters}>
            <View style={styles.faces}>
              {supporters.slice(0, FACES).map((p, i) => (
                <View
                  key={p.id}
                  style={[styles.face, i > 0 && styles.faceOverlap, { backgroundColor: C.bg, zIndex: FACES - i }]}
                >
                  <Avatar uri={p.pfp} name={p.name} size={24} />
                </View>
              ))}
            </View>
            <Text style={[styles.supportersText, { color: C.txt }]}>
              {supporters.length} {supporters.length === 1 ? "supporter" : "supporters"}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  post: { marginHorizontal: 16, marginBottom: 28 },
  photo: { width: "100%", aspectRatio: 1, borderRadius: layout.photoRadius, overflow: "hidden" },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "42%" },
  top: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cause: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: ON_PHOTO_BG,
    flexShrink: 1,
  },
  causeText: { fontFamily: "Roobert-SemiBold", fontSize: 13, color: ON_PHOTO_INK, flexShrink: 1 },
  actions: { flexDirection: "row", gap: 8 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ON_PHOTO_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  author: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  authorText: { flexShrink: 1 },
  authorKicker: { fontFamily: "Roobert-Medium", fontSize: 10, letterSpacing: 0.5, color: "rgba(255,255,255,0.8)" },
  authorName: { fontFamily: "Roobert-Bold", fontSize: 17, letterSpacing: -0.3, color: ON_PHOTO_BG },
  authorTime: { fontFamily: "Roobert-Regular", fontSize: 13, letterSpacing: 0 },
  info: { paddingTop: 12, paddingHorizontal: 2, gap: 3 },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  headingText: { flex: 1, minWidth: 0, gap: 3 },
  name: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4 },
  meta: { fontFamily: "Roobert-Regular", fontSize: 14 },
  supporters: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  faces: { flexDirection: "row" },
  face: { padding: 2, borderRadius: 10 },
  faceOverlap: { marginLeft: -10 },
  supportersText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
});
