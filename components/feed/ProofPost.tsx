import { MiniMap } from "@/components/feed/MiniMap";
import { ProofVideo } from "@/components/feed/ProofVideo";
import { ViaPill } from "@/components/feed/ViaPill";
import { CardBusiness } from "@/components/explore/BusinessCard";
import { Avatar } from "@/components/ui/Avatar";
import { Glass } from "@/components/ui/Glass";
import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { formatDistance, isVideo, thumbnailOf } from "@/lib/proof";
import { uniqueSupporters } from "@/lib/supporters";
import { formatTagLabel } from "@/lib/tagName";
import { timeAgo } from "@/lib/time";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { BadgeCheck, Camera, Share as ShareIcon, Trophy, Unplug, Volume2, VolumeX } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import { Alert, Image, Share, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface ProofPostData {
  id: string;
  media: string;
  /** "VIDEO" for a proof video (with `poster` as its still frame); otherwise a photo. */
  mediaType?: string | null;
  poster?: string | null;
  createdAt: string;
  author?: { id: string; name: string; pfp?: string | null } | null;
  business: CardBusiness;
  /** Distance from the viewer, if known. */
  meters?: number | null;
  /** Where the business is, if known. Shows the mini map. */
  coords?: { lat: number; lng: number } | null;
  /** Place on this week's board, if the business is on it. */
  rank?: number | null;
  /** The post that brought this person here. `media` is null once that story has expired. */
  via?: {
    id: string;
    media?: string | null;
    mediaType?: string | null;
    poster?: string | null;
    author?: { id: string; name: string } | null;
  } | null;
}

export interface ProofPostProps {
  post: ProofPostData;
  now: number;
  /** A video plays only while its post is the one on screen. */
  active?: boolean;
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
export function ProofPost({ post, now, active = false, style }: ProofPostProps) {
  const C = useColors();
  const video = isVideo(post);
  const [muted, setMuted] = useState(true);
  const { author, business } = post;
  const supporters = useMemo(() => uniqueSupporters(business.checkins), [business.checkins]);

  // One cause on the photo, then a "+N" bubble for the rest.
  const causes = Array.from(
    new Map(
      (business.tags ?? []).filter((t) => t.status !== "DISPUTED").map((t) => [String(t.causeTagId), t]),
    ).values(),
  );
  const cause = causes[0];
  const moreCauses = causes.length - 1;
  const place = getCityState(business.location?.address ?? undefined);
  const details = [
    post.meters != null ? formatDistance(post.meters) : null,
    business.type?.find((t) => !!t?.trim()),
  ].filter(Boolean);

  const openBusiness = () => router.push(`/business/${business.id}`);

  // Check in at this business yourself: the check-in screen opens with it already picked.
  function checkInHere() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Passing this post along credits it with bringing you in ("came from Ana's post").
    router.push({
      pathname: "/checkin",
      params: {
        businessId: String(business.id),
        viaPostId: String(post.id),
        // Shown on the check-in screen ("checking in from Ana's post").
        viaName: author?.name ?? "",
        viaMedia: thumbnailOf(post) ?? "",
      },
    });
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
          accessibilityLabel={`Proof ${video ? "video" : "photo"} from ${business.name}`}
          style={StyleSheet.absoluteFill}
        >
          {video ? (
            <ProofVideo uri={post.media} poster={post.poster} active={active} muted={muted} />
          ) : (
            <Image source={{ uri: post.media }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          )}
          <LinearGradient colors={SCRIM} style={styles.scrim} />
        </TouchableOpacity>

        <View style={styles.top} pointerEvents="box-none">
          {cause ? (
            <View
              style={styles.causes}
              accessible
              accessibilityLabel={
                moreCauses > 0
                  ? `${formatTagLabel(cause.tag.name)} and ${moreCauses} more ${moreCauses === 1 ? "cause" : "causes"}`
                  : formatTagLabel(cause.tag.name)
              }
            >
              <Glass edgeHighlight={false} style={styles.cause} radius={20} intensity={10}>
                <View style={[styles.causeDot, { backgroundColor: C.checkin }]} />
                <Text style={styles.causeText} numberOfLines={1}>
                   - #{(cause.tag.name)}
                </Text>
              </Glass>
              {moreCauses > 0 ? (
                <Glass edgeHighlight={false} style={styles.more} radius={20} intensity={10}>
                  <Text style={styles.causeText}>+{moreCauses}</Text>
                </Glass>
              ) : null}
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
              onPress={checkInHere}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`Plug in: check in at ${business.name}`}
              style={[styles.plugIn, { backgroundColor: C.checkin }]}
            >
              <Text style={[styles.plugInText, { color: C.onCheckin }]}>plug in</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.bottom} pointerEvents="box-none">
          <View style={styles.bottomLeft} pointerEvents="box-none">
          {post.via ? (
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                router.push(post.via?.media ? `/stories/${business.id}` : `/business/${business.id}`);
              }}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`Plugged in by ${post.via.author?.name ?? "someone"}`}
            >
              <ViaPill name={post.via.author?.name} media={thumbnailOf(post.via)} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => author && router.push(`/user/${author.id}`)}
            disabled={!author}
            activeOpacity={0.82}
            style={styles.author}
          >
            <Avatar uri={author?.pfp} name={author?.name} size={40} />
            <View style={styles.authorText}>
              <Text style={styles.authorKicker}>SUPPORTED BY</Text>
              <Text style={styles.authorName} numberOfLines={1}>
                {author?.name ?? "Someone"}
                <Text style={styles.authorTime}>{`  ${timeAgo(post.createdAt, now)}`}</Text>
              </Text>
            </View>
          </TouchableOpacity>
          </View>
          <View style={styles.bottomRight} pointerEvents="box-none">
            {video ? (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  setMuted((m) => !m);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"}
              >
                <Glass edgeHighlight={false} radius={17} intensity={10} style={styles.sound}>
                  {muted ? (
                    <VolumeX size={16} color={ON_PHOTO_BG} strokeWidth={2.2} />
                  ) : (
                    <Volume2 size={16} color={ON_PHOTO_BG} strokeWidth={2.2} />
                  )}
                </Glass>
              </TouchableOpacity>
            ) : null}
            {post.coords ? <MiniMap name={business.name} lat={post.coords.lat} lng={post.coords.lng} /> : null}
          </View>
        </View>
      </View>

      <TouchableOpacity onPress={openBusiness} activeOpacity={0.82} style={styles.info}>
        <View style={styles.heading}>
          <View style={styles.headingText}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>
                {business.name}
              </Text>
              <BadgeCheck
                size={25}
                color={C.accentInv}
                fill={C.accent}
                strokeWidth={2}
                accessibilityLabel="Checked in with photo proof"
              />
            </View>
            {place ? (
              <View style={styles.placeRow}>
                <View style={[styles.placeDot, { backgroundColor: C.checkin }]} />
                <Text style={[styles.meta, styles.placeText, { color: C.txt2 }]} numberOfLines={1}>
                  {place}
                </Text>
              </View>
            ) : null}
            {details.length > 0 && (
              <Text style={[styles.meta, { color: C.txt2 }]} numberOfLines={1}>
                {details.join("  ·  ")}
              </Text>
            )}
          </View>
          {business.avatar ? <Avatar uri={business.avatar} name={business.name} size={46} /> : null}
        </View>
        {(supporters.length > 0 || post.rank) && (
          <View style={styles.supporters}>
            {supporters.length > 0 && (
              <View style={styles.supportersLeft}>
                <View style={styles.faces}>
                  {supporters.slice(0, FACES).map((p, i) => (
                    <View
                      key={p.id}
                      style={[styles.face, i > 0 && styles.faceOverlap, { backgroundColor: C.bg, zIndex: FACES - i }]}
                    >
                      <Avatar uri={p.pfp} name={p.name} size={24} radius={12} />
                    </View>
                  ))}
                </View>
                <Text style={[styles.supportersText, { color: C.txt }]}>
                  {supporters.length} {supporters.length === 1 ? "supporter" : "supporters"}
                </Text>
              </View>
            )}
            {post.rank ? (
              <View
                style={[styles.rank, { backgroundColor: C.card }]}
                accessible
                accessibilityLabel={`Placed number ${post.rank} on this week's board`}
              >
                <Trophy size={14} color={C.txt} fill={post.rank <= 3 ? C.txt : "none"} strokeWidth={2.2} />
                <Text style={[styles.rankText, { color: C.txt }]}>placed #{post.rank}</Text>
              </View>
            ) : null}
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  post: { marginHorizontal: 16, marginBottom: 30, marginTop: 20 },
  photo: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 32,
    overflow: "hidden",
  },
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
    height: 37,
    paddingHorizontal: 14,
    flexShrink: 1,
  },
  causeDot: { width: 7, height: 7, borderRadius: 4 },
  causes: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  more: {
    height: 37,
    minWidth: 37,
    paddingHorizontal: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  causeText: {
    fontFamily: "Roobert-Bold",
    fontSize: 12,
    color: ON_PHOTO_BG,
    flexShrink: 1,
  },
  actions: { flexDirection: "row", gap: 8 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ON_PHOTO_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  plugIn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  plugInText: { fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2 },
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
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },
  authorText: { flexShrink: 1 },
  bottomRight: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  sound: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  bottomLeft: { flexShrink: 1, gap: 10, alignItems: "flex-start" },
  authorKicker: {
    fontFamily: "Roobert-Medium",
    fontSize: 10,
    letterSpacing: 0.5,
    color: "rgba(255,255,255,0.8)",
  },
  authorName: {
    fontFamily: "Roobert-Bold",
    fontSize: 17,
    letterSpacing: -0.3,
    color: ON_PHOTO_BG,
  },
  authorTime: { fontFamily: "Roobert-Regular", fontSize: 13, letterSpacing: 0 },
  info: { paddingTop: 12, paddingHorizontal: 2, gap: 3 },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  headingText: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  name: {
    flexShrink: 1,
    fontFamily: "Roobert-Bold",
    fontSize: 18,
    letterSpacing: -0.4,
  },
  meta: { fontFamily: "Roobert-Regular", fontSize: 14 },
  placeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  placeDot: { width: 7, height: 7, borderRadius: 4 },
  placeText: { flexShrink: 1 },
  supporters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  supportersLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  rank: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 14,
    backgroundColor: ON_PHOTO_BG,
    
    borderRadius: 10,
    marginLeft: "auto",
  },
  rankText: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 13,
    letterSpacing: -0.2,
  },
  faces: { flexDirection: "row" },
  face: { padding: 2, borderRadius: 14 },
  faceOverlap: { marginLeft: -10 },
  supportersText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
});
