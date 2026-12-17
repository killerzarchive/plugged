import { Avatar } from "@/components/ui/Avatar";
import { layout, squircle } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatDistance } from "@/lib/proof";
import { formatTagLabel } from "@/lib/tagName";
import { timeAgo } from "@/lib/time";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Camera, MapPin, Store } from "lucide-react-native";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface ProofPostData {
  id: string;
  media: string;
  createdAt: string;
  author?: { id: string; name: string; pfp?: string | null } | null;
  business: {
    id: string;
    name: string;
    avatar?: string | null;
    tags?: { status?: string | null; tag: { id: string; name: string } }[] | null;
  };
  /** Distance from the viewer, if known. */
  meters?: number | null;
}

export interface ProofPostProps {
  post: ProofPostData;
  now: number;
  style?: ViewStyle;
}

/**
 * One proof check-in in the feed — Threads-style row (squircle avatar in a
 * left column, text on the right) with a BeReal-style photo card: the proof
 * photo full-bleed, the business inset top-left, a location pin bottom-left.
 *
 * @example <ProofPost post={p} now={Date.now()} />
 */
export function ProofPost({ post, now, style }: ProofPostProps) {
  const C = useColors();
  const { author, business } = post;
  const causes = (business.tags ?? []).filter((t) => t.status !== "DISPUTED").slice(0, 3);

  const openStory = () => {
    Haptics.selectionAsync();
    router.push(`/stories/${business.id}`);
  };
  const openBusiness = () => router.push(`/business/${business.id}`);
  const openAuthor = () => author && router.push(`/user/${author.id}`);

  return (
    <View style={[styles.row, { borderBottomColor: C.border }, style]}>
      <TouchableOpacity onPress={openAuthor} activeOpacity={0.82}>
        <Avatar uri={author?.pfp} name={author?.name} size={40} />
      </TouchableOpacity>

      <View style={styles.body}>
        {/* Name · time */}
        <View style={styles.headLine}>
          <Text onPress={openAuthor} style={[styles.name, { color: C.txt }]} numberOfLines={1}>
            {author?.name ?? "Someone"}
          </Text>
          <Text style={[styles.time, { color: C.txt3 }]}>{timeAgo(post.createdAt, now)}</Text>
        </View>
        <Text style={[styles.action, { color: C.txt2 }]} numberOfLines={2}>
          supported{" "}
          <Text onPress={openBusiness} style={[styles.actionBiz, { color: C.txt }]}>
            {business.name}
          </Text>
        </Text>

        {/* BeReal-style proof card */}
        <TouchableOpacity onPress={openStory} activeOpacity={0.9} style={[styles.photo, { backgroundColor: C.card2 }]}>
          <Image source={{ uri: post.media }} style={StyleSheet.absoluteFill} resizeMode="cover" />

          <TouchableOpacity
            onPress={openBusiness}
            activeOpacity={0.82}
            style={[styles.inset, { borderColor: C.bg, backgroundColor: C.card2 }]}
          >
            {business.avatar ? (
              <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Store size={18} color={C.txt3} strokeWidth={1.8} />
            )}
          </TouchableOpacity>

          <View style={[styles.proofTag, { backgroundColor: C.bg }]}>
            <Camera size={11} color={C.txt} strokeWidth={2} />
            <Text style={[styles.proofTagText, { color: C.txt }]}>Proof</Text>
          </View>

          <View style={[styles.pin, { backgroundColor: C.bg }]}>
            <MapPin size={12} color={C.txt} strokeWidth={2} />
            <Text style={[styles.pinText, { color: C.txt }]} numberOfLines={1}>
              {business.name}
              {post.meters != null ? `  ·  ${formatDistance(post.meters)}` : ""}
            </Text>
          </View>
        </TouchableOpacity>

        {causes.length > 0 && (
          <View style={styles.chips}>
            {causes.map((t) => (
              <View key={t.tag.id} style={[styles.chip, { borderColor: C.border }]}>
                <Text style={[styles.chipText, { color: C.txt2 }]} numberOfLines={1}>
                  {formatTagLabel(t.tag.name)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const INSET = 46;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: layout.borderWidth,
  },
  body: { flex: 1, minWidth: 0 },
  headLine: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  name: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3, flexShrink: 1 },
  time: { fontFamily: "Roobert-Regular", fontSize: 13 },
  action: { fontFamily: "Roobert-Regular", fontSize: 15, lineHeight: 20, marginTop: 1 },
  actionBiz: { fontFamily: "Roobert-SemiBold" },
  photo: {
    marginTop: 10,
    width: "100%",
    aspectRatio: 4 / 5,
    borderRadius: layout.photoRadius,
    overflow: "hidden",
  },
  inset: {
    position: "absolute",
    top: 12,
    left: 12,
    width: INSET,
    height: INSET,
    borderRadius: squircle(INSET),
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  proofTag: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 24,
    borderRadius: 8,
  },
  proofTagText: { fontFamily: "Roobert-SemiBold", fontSize: 11 },
  pin: {
    position: "absolute",
    left: 12,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: layout.chipRadius,
    maxWidth: "90%",
  },
  pinText: { fontFamily: "Roobert-SemiBold", fontSize: 12, flexShrink: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: layout.borderWidth,
    maxWidth: 160,
  },
  chipText: { fontFamily: "Roobert-Medium", fontSize: 11 },
});
