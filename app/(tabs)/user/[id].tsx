import { ALL_BUSINESSES, LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { Avatar } from "@/components/ui/Avatar";
import { TabHeader } from "@/components/ui/TabHeader";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useMyLocation } from "@/hooks/useMyLocation";
import { getCityState } from "@/lib/address";
import { getAvatarColor } from "@/lib/avatarColor";
import { boardEntries, boardRanks } from "@/lib/board";
import { haversineKm } from "@/lib/geo";
import { isLiveStory, StoryLike } from "@/lib/proof";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ArrowLeft, ChevronRight, MapPin } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Someone else's impact profile: the same look as your Profile tab, without
// editing, settings or a follow button (Plugged is for finding places, not a social feed).
const USER_PROFILE = gql`
  query UserProfile($userId: Int!) {
    user(userId: $userId) {
      id
      name
      pfp
      bio
      points
      location { address }
      checkins {
        id
        createdAt
        business { id name avatar location { address } }
      }
      followingCauses { id name }
      businesses { id name avatar }
      posts { id type media mediaType poster createdAt business { id } }
    }
  }
`;

// People this person plugged in. Its own query (errors ignored), so the page
// still loads on a server without it.
const USER_PLUGS = gql`
  query UserPlugs($userId: Int!) {
    user(userId: $userId) { id plugsCount }
  }
`;

const ME_ID = gql`
  query MeId { me { id } }
`;

interface ProfileUser {
  id: string;
  name?: string | null;
  pfp?: string | null;
  bio?: string | null;
  points?: number | null;
  location?: { address?: string | null } | null;
  checkins?: {
    id: string;
    createdAt: string;
    business?: { id: string; name: string; avatar?: string | null; location?: { address?: string | null } | null } | null;
  }[] | null;
  followingCauses?: { id: string; name: string }[] | null;
  businesses?: { id: string; name: string; avatar?: string | null }[] | null;
  posts?: (StoryLike & { id: string; business?: { id: string } | null })[] | null;
}

interface BizTags {
  allBusinesses: CardBusiness[];
}

interface BoardData {
  leaderboardBusinessesByPoints: { periodPoints: number; business: { id: string; location?: { address?: string | null } | null } }[];
}

const DAY_MS = 86_400_000;

/** Consecutive days with at least one check-in, counting back from today (or yesterday). */
function computeStreak(dates: string[], now: number): number {
  const days = new Set(dates.map((d) => Math.floor(new Date(d).getTime() / DAY_MS)));
  let day = Math.floor(now / DAY_MS);
  if (!days.has(day)) day -= 1;
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

export default function UserProfileScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = id ? parseInt(id, 10) : 0;
  const [now] = useState(() => Date.now());

  const { data, loading, error, refetch, networkStatus } = useQuery<{ user: ProfileUser | null }>(USER_PROFILE, {
    variables: { userId },
    skip: !userId,
    notifyOnNetworkStatusChange: true,
  });
  const { data: plugsData, refetch: refetchPlugs } = useQuery<{ user: { id: string; plugsCount: number } | null }>(
    USER_PLUGS,
    { variables: { userId }, skip: !userId, errorPolicy: "ignore" },
  );
  const { data: meData } = useQuery<{ me: { id: string } | null }>(ME_ID);
  const { data: bizData } = useQuery<BizTags>(ALL_BUSINESSES);

  // This page stays mounted as a hidden tab, so refresh it whenever it comes back.
  useFocusEffect(
    React.useCallback(() => {
      if (!userId) return;
      refetch().catch(() => undefined);
      refetchPlugs().catch(() => undefined);
    }, [userId, refetch, refetchPlugs]),
  );

  const user = data?.user;
  const plugs = plugsData?.user?.plugsCount ?? 0;
  const isMe = !!meData?.me?.id && String(meData.me.id) === String(id);

  const checkins = useMemo(() => user?.checkins ?? [], [user]);
  const streak = useMemo(() => computeStreak(checkins.map((c) => c.createdAt), now), [checkins, now]);

  // Businesses they've supported, most recent first, with visit counts.
  const supported = useMemo(() => {
    const byId = new Map<string, { business: NonNullable<(typeof checkins)[number]["business"]>; count: number; last: string }>();
    for (const c of checkins) {
      if (!c.business) continue;
      const cur = byId.get(c.business.id);
      if (cur) {
        cur.count += 1;
        if (c.createdAt > cur.last) cur.last = c.createdAt;
      } else {
        byId.set(c.business.id, { business: c.business, count: 1, last: c.createdAt });
      }
    }
    return [...byId.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [checkins]);

  const tagsByBiz = useMemo(
    () =>
      new Map(
        (bizData?.allBusinesses ?? []).map((b) => [
          String(b.id),
          (b.tags ?? []).filter((t) => t.status !== "DISPUTED").map((t) => ({ id: t.tag.id, name: t.tag.name })),
        ]),
      ),
    [bizData],
  );

  // Causes their check-ins went to, from the (non-disputed) tags on each business.
  const causes = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of supported) {
      for (const t of tagsByBiz.get(String(s.business.id)) ?? []) {
        const cur = counts.get(t.id);
        if (cur) cur.count += s.count;
        else counts.set(t.id, { name: t.name, count: s.count });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [supported, tagsByBiz]);

  // Their live proof story, if they posted one in the last 24 h: blue ring, tap to watch.
  const liveStoryBusinessId = useMemo(() => {
    const post = (user?.posts ?? []).find((p) => p.business?.id && isLiveStory(p, now));
    return post?.business?.id ? String(post.business.id) : null;
  }, [user, now]);

  // This week's board places, the same as the Board, Explore and your Profile.
  const { city: hereCity, coords } = useMyLocation();
  const { data: boardData } = useQuery<BoardData>(LEADERBOARD_BUSINESSES_BY_POINTS, {
    variables: { period: "7d", take: 100 },
  });
  const rankById = useMemo(
    () => boardRanks(boardEntries(boardData?.leaderboardBusinessesByPoints ?? [], hereCity)),
    [boardData, hereCity],
  );

  if (loading && !user) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  if (error || !user) {
    return (
      <View style={[styles.root, styles.center, styles.pad, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <Text style={[styles.notFound, { color: C.txt }]}>We couldn&apos;t find this person</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          style={[styles.backPill, { backgroundColor: C.accent }]}
        >
          <Text style={[styles.backPillText, { color: C.accentInv }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const name = user.name?.trim() || "Someone";
  const firstName = name.split(/\s+/)[0];
  const city = getCityState(user.location?.address ?? undefined);
  const followed = user.followingCauses ?? [];
  const added = user.businesses ?? [];
  const bizById = new Map((bizData?.allBusinesses ?? []).map((b) => [String(b.id), b]));

  const businessRow = (b: { id: string; name: string; avatar?: string | null }, meta: string | null) => {
    const tag = tagsByBiz.get(String(b.id))?.[0]?.name;
    const rank = rankById.get(String(b.id));
    return (
      <TouchableOpacity
        key={b.id}
        onPress={() => {
          Haptics.selectionAsync();
          router.push(`/business/${b.id}`);
        }}
        activeOpacity={0.82}
        accessibilityRole="button"
        style={styles.row}
      >
        <Avatar uri={b.avatar} name={b.name} size={44} radius={22} color={getAvatarColor(String(b.id))} />
        <View style={styles.flex}>
          <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>{b.name}</Text>
          {tag || meta ? (
            <View style={styles.metaRow}>
              {tag ? (
                <View style={[styles.tag, { backgroundColor: C.checkin }]}>
                  <Text style={[styles.tagText, { color: C.txt }]} numberOfLines={1}>#{tag}</Text>
                </View>
              ) : null}
              {meta ? <Text style={[styles.rowMeta, { color: C.txt }]} numberOfLines={1}>{meta}</Text> : null}
            </View>
          ) : null}
        </View>
        {rank ? (
          <View style={styles.rankPill}>
            <Text style={[styles.rankText, { color: C.checkin }]}>#{rank} on Leaderboard</Text>
          </View>
        ) : (
          <ChevronRight size={16} color={C.txt3} strokeWidth={2} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      {/* The same header as every tab, titled with their name. */}
      <TabHeader title={name.toLowerCase()} dot />
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            router.back();
          }}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        {isMe ? (
          <TouchableOpacity
            onPress={() => router.replace("/profile")}
            activeOpacity={0.82}
            accessibilityRole="button"
            style={[styles.youPill, { borderColor: C.border }]}
          >
            <Text style={[styles.youText, { color: C.txt }]}>This is you</Text>
            <ChevronRight size={14} color={C.txt2} strokeWidth={2} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}
        refreshControl={
          <RefreshControl
            refreshing={networkStatus === 4}
            onRefresh={() => {
              refetch();
              refetchPlugs();
            }}
            tintColor={C.txt3}
          />
        }
      >
        {/* Identity: a round avatar, blue-ringed while their proof story is live (tap to watch it). */}
        <View style={styles.identity}>
          <TouchableOpacity
            disabled={!liveStoryBusinessId}
            onPress={() => {
              Haptics.selectionAsync();
              router.push(`/stories/${liveStoryBusinessId}`);
            }}
            activeOpacity={0.82}
            accessibilityLabel={liveStoryBusinessId ? `Watch ${firstName}'s live story` : undefined}
            style={[styles.avatarRing, { borderColor: liveStoryBusinessId ? C.checkin : C.border }]}
          >
            <Avatar uri={user.pfp} name={name} size={AVATAR_SIZE} radius={AVATAR_SIZE / 2} color={getAvatarColor(String(user.id))} />
          </TouchableOpacity>
          <Text style={[styles.name, { color: C.txt }]}>{name}</Text>
          {city ? (
            <View style={styles.cityRow}>
              <MapPin size={13} color={C.bg} fill={C.txt2} strokeWidth={2} />
              <Text style={[styles.city, { color: C.txt2 }]}>{city}</Text>
            </View>
          ) : null}
          {user.bio ? <Text style={[styles.bio, { color: C.txt2 }]}>{user.bio}</Text> : null}
        </View>

        {/* Impact: the two numbers that matter big, the rest in one line. */}
        <View style={styles.stats}>
          <View style={[styles.stat, { borderColor: C.border }]}>
            <Text style={[styles.statNum, { color: C.txt }]}>{(user.points ?? 0).toLocaleString()}</Text>
            <Text style={[styles.statLabel, { color: C.txt2 }]}>points</Text>
          </View>
          <View style={[styles.stat, { borderColor: C.border }]}>
            <Text style={[styles.statNum, { color: C.txt }]}>{plugs.toLocaleString()}</Text>
            <View style={styles.statLabelRow}>
              <View style={[styles.statDot, { backgroundColor: C.checkin }]} />
              <Text style={[styles.statLabel, { color: C.txt2 }]}>plugged in</Text>
            </View>
          </View>
        </View>
        <Text style={[styles.statLine, { color: C.txt2 }]}>
          <Text style={[styles.statLineNum, { color: C.txt }]}>{checkins.length}</Text> check-in{checkins.length === 1 ? "" : "s"}
          {"  ·  "}
          <Text style={[styles.statLineNum, { color: C.txt }]}>{supported.length}</Text> business{supported.length === 1 ? "" : "es"}
          {"  ·  "}
          <Text style={[styles.statLineNum, { color: C.txt }]}>{streak}</Text>-day streak
        </Text>

        {/* Causes they've supported */}
        <SectionTitle title="Causes supported" />
        {causes.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>{firstName} hasn&apos;t checked in anywhere with causes yet.</Text>
        ) : (
          <View style={styles.chips}>
            {causes.map((c) => (
              <View key={c.name} style={[styles.causeTag, { backgroundColor: C.checkin }]}>
                <Text style={[styles.causeText, { color: C.txt }]}>#{c.name}</Text>
                <Text style={[styles.causeCount, { color: C.txt2 }]}>{c.count}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Causes they follow */}
        {followed.length > 0 ? (
          <>
            <SectionTitle title="Causes followed" />
            <View style={styles.chips}>
              {followed.map((c) => (
                <View key={c.id} style={[styles.followChip, { borderColor: C.border }]}>
                  <Text style={[styles.causeText, { color: C.txt }]}>#{c.name}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {/* Businesses they've supported */}
        <SectionTitle title="Businesses supported" />
        {supported.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>No check-ins yet.</Text>
        ) : (
          supported
            .slice(0, 20)
            .map(({ business, count }) =>
              businessRow(
                business,
                [`${count} check-in${count === 1 ? "" : "s"}`, getCityState(business.location?.address ?? undefined)]
                  .filter(Boolean)
                  .join(" · "),
              ),
            )
        )}

        {/* Businesses they added: the same cards as Explore's "Near you" list. */}
        {added.length > 0 && (
          <>
            <SectionTitle title="Businesses added" />
            {added.map((b) => {
              const full = bizById.get(String(b.id));
              if (!full) return businessRow(b, null);
              const lat = full.location?.latitude;
              const lng = full.location?.longitude;
              const meters = coords && lat != null && lng != null ? haversineKm(coords.lat, coords.lng, lat, lng) * 1000 : null;
              return <BusinessCard key={b.id} business={full} meters={meters} rank={rankById.get(String(b.id)) ?? null} />;
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** A section title with the blue dot, as on your Profile, Explore and the Board. */
function SectionTitle({ title }: { title: string }) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.section, { color: C.txt }]} numberOfLines={1}>{title}</Text>
    </View>
  );
}

const AVATAR_SIZE = 96;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  pad: { padding: 24, gap: 16 },
  notFound: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4 },
  backPill: { height: 44, paddingHorizontal: 24, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  backPillText: { fontFamily: "Roobert-Bold", fontSize: 14 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, paddingBottom: 6 },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  youPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  youText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  identity: { alignItems: "center", paddingHorizontal: 18, paddingTop: 4 },
  avatarRing: { padding: 4, borderRadius: AVATAR_SIZE / 2 + 7, borderWidth: 3 },
  name: { fontFamily: "Roobert-Bold", fontSize: 26, letterSpacing: -0.8, marginTop: 12, textAlign: "center" },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  city: { fontFamily: "Roobert-Medium", fontSize: 14 },
  bio: { fontFamily: "Roobert-Regular", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 8 },
  stats: { flexDirection: "row", gap: 8, paddingHorizontal: 10, marginTop: 22 },
  stat: { flex: 1, paddingVertical: 18, paddingHorizontal: 18, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth * 2 },
  statNum: { fontFamily: "Roobert-Bold", fontSize: 34, letterSpacing: -1.4 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statDot: { width: 7, height: 7, borderRadius: 4 },
  statLabel: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  statLine: { fontFamily: "Roobert-Medium", fontSize: 13, textAlign: "center", marginTop: 14 },
  statLineNum: { fontFamily: "Roobert-Bold" },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 28, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  section: { flexShrink: 1, fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  empty: { fontFamily: "Roobert-Regular", fontSize: 13, lineHeight: 19, paddingHorizontal: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 18 },
  causeTag: { flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 11, borderRadius: 8 },
  followChip: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth * 2,
    justifyContent: "center",
  },
  causeText: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.1 },
  causeCount: { fontFamily: "Roobert-Bold", fontSize: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 22,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  rowName: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  tag: { flexShrink: 0, maxWidth: "60%", height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center" },
  tagText: { fontFamily: "Roobert-SemiBold", fontSize: 11, letterSpacing: -0.1 },
  rowMeta: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 12 },
  rankPill: { flexDirection: "row", alignItems: "center", gap: 6, height: 28, paddingHorizontal: 11, borderRadius: 14 },
  rankText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
});
