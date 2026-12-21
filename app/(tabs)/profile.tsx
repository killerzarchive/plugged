import { ALL_BUSINESSES, LEADERBOARD_BUSINESSES_BY_POINTS, ME_QUERY } from "@/app/apollo/queries/general";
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
import { router } from "expo-router";
import { ChevronRight, MapPin, Pencil } from "lucide-react-native";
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

// People you "plugged in": they checked in from one of your proof posts.
// Its own query (errors ignored), so the profile still loads on a server without it.
const MY_PLUGS = gql`
  query MyPlugs {
    me {
      id
      plugsCount
    }
  }
`;

interface MeData {
  me: {
    id: string;
    name: string;
    pfp?: string | null;
    bio?: string | null;
    points?: number | null;
    visits?: number | null;
    location?: { address?: string | null } | null;
    checkins?: {
      id: string;
      createdAt: string;
      business?: { id: string; name: string; avatar?: string | null; location?: { address?: string | null } | null } | null;
    }[] | null;
    followingCauses?: { id: string; name: string; icon?: string | null }[] | null;
    businesses?: { id: string; name: string; avatar?: string | null }[] | null;
  } | null;
}

interface BizTags {
  allBusinesses: (CardBusiness & {
    posts?: (StoryLike & { author?: { id: string } | null })[] | null;
  })[];
}

interface BoardData {
  leaderboardBusinessesByPoints: { periodPoints: number; business: { id: string; location?: { address?: string | null } | null } }[];
}

const DAY_MS = 86_400_000;

/** Consecutive days with at least one check-in, counting back from today (or yesterday). */
function computeStreak(dates: string[], now: number): number {
  const days = new Set(dates.map((d) => Math.floor(new Date(d).getTime() / DAY_MS)));
  let day = Math.floor(now / DAY_MS);
  if (!days.has(day)) day -= 1; // today not done yet — streak still alive from yesterday
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

export default function ProfileScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [now] = useState(() => Date.now());

  const { data, loading, refetch, networkStatus } = useQuery<MeData>(ME_QUERY, { notifyOnNetworkStatusChange: true });
  const { data: plugsData, refetch: refetchPlugs } = useQuery<{ me: { id: string; plugsCount: number } | null }>(
    MY_PLUGS,
    { errorPolicy: "ignore" },
  );
  const plugs = plugsData?.me?.plugsCount ?? 0;
  const { data: bizData } = useQuery<BizTags>(ALL_BUSINESSES);
  const me = data?.me;

  const checkins = useMemo(() => me?.checkins ?? [], [me]);
  const streak = useMemo(() => computeStreak(checkins.map((c) => c.createdAt), now), [checkins, now]);

  // Businesses you've supported, most recent first, with visit counts.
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

  // Causes your check-ins went to, from the (non-disputed) tags on each business.
  const causes = useMemo(() => {
    const tagsByBiz = new Map((bizData?.allBusinesses ?? []).map((b) => [String(b.id), b.tags ?? []]));
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of supported) {
      for (const t of tagsByBiz.get(String(s.business.id)) ?? []) {
        if (t.status === "DISPUTED") continue;
        const cur = counts.get(t.tag.id);
        if (cur) cur.count += s.count;
        else counts.set(t.tag.id, { name: t.tag.name, count: s.count });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [supported, bizData]);

  // Your live proof story, if you posted one in the last 24 h: the avatar gets a blue ring and opens it.
  const liveStoryBusinessId = useMemo(() => {
    if (!me) return null;
    for (const b of bizData?.allBusinesses ?? []) {
      if ((b.posts ?? []).some((p) => p.author?.id === me.id && isLiveStory(p, now))) return String(b.id);
    }
    return null;
  }, [bizData, me, now]);

  const tagsByBiz = useMemo(
    () =>
      new Map(
        (bizData?.allBusinesses ?? []).map((b) => [
          String(b.id),
          (b.tags ?? []).filter((t) => t.status !== "DISPUTED").map((t) => t.tag.name),
        ]),
      ),
    [bizData],
  );

  // This week's board places, the same as the Board and Explore.
  const { city: hereCity, coords } = useMyLocation();
  const { data: boardData } = useQuery<BoardData>(LEADERBOARD_BUSINESSES_BY_POINTS, {
    variables: { period: "7d", take: 100 },
  });
  const rankById = useMemo(
    () => boardRanks(boardEntries(boardData?.leaderboardBusinessesByPoints ?? [], hereCity)),
    [boardData, hereCity],
  );

  if (loading && !me) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  const city = getCityState(me?.location?.address ?? undefined);
  const followed = me?.followingCauses ?? [];
  const added = me?.businesses ?? [];
  const bizById = new Map((bizData?.allBusinesses ?? []).map((b) => [String(b.id), b]));

  const businessRow = (
    b: { id: string; name: string; avatar?: string | null },
    meta: string | null,
  ) => {
    const tags = tagsByBiz.get(String(b.id)) ?? [];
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
        style={[styles.row]}
      >
        <Avatar uri={b.avatar} name={b.name} size={44} radius={22} color={getAvatarColor(String(b.id))} />
        <View style={styles.flex}>
          <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>{b.name}</Text>
          {/* The tag sits on the second line so the name keeps the full width. */}
          {tags[0] || meta ? (
            <View style={styles.metaRow}>
              {tags[0] ? (
                <View style={[styles.tag, { backgroundColor: C.checkin }]}>
                  <Text style={[styles.tagText, { color: C.txt }]} numberOfLines={1}>#{tags[0]}</Text>
                </View>
              ) : null}
              {meta ? <Text style={[styles.rowMeta, { color: 'white' }]} numberOfLines={1}>{meta}</Text> : null}
            </View>
          ) : null}
        </View>
        {rank ? (
          // Outlined like first place's points pill on the Board.
          <View style={[styles.rankPill]}>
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
      <TabHeader title="profile" dot settings />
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
        {/* Identity: a round avatar, blue-ringed while your proof story is live (tap to watch it). */}
        <View style={styles.identity}>
          <View>
            <TouchableOpacity
              disabled={!liveStoryBusinessId}
              onPress={() => {
                Haptics.selectionAsync();
                router.push(`/stories/${liveStoryBusinessId}`);
              }}
              activeOpacity={0.82}
              accessibilityLabel={liveStoryBusinessId ? "Watch your live story" : undefined}
              style={[styles.avatarRing, { borderColor: liveStoryBusinessId ? C.checkin : C.border }]}
            >
              <Avatar uri={me?.pfp} name={me?.name} size={AVATAR_SIZE} radius={AVATAR_SIZE / 2} color={getAvatarColor(me?.id)} />
            </TouchableOpacity>
            {/* Edit profile, floating on the avatar's bottom right. */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                router.push("/edit-profile");
              }}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              hitSlop={8}
              style={[styles.editFab, { backgroundColor: C.accent, borderColor: C.bg }]}
            >
              <Pencil size={14} color={C.accentInv} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.name, { color: C.txt }]}>{me?.name ?? ""}</Text>
          {city ? (
            <View style={styles.cityRow}>
              <MapPin size={13} color={C.bg} fill={C.txt2} strokeWidth={2} />
              <Text style={[styles.city, { color: C.txt2 }]}>{city}</Text>
            </View>
          ) : null}
          {me?.bio ? <Text style={[styles.bio, { color: C.txt2 }]}>{me.bio}</Text> : null}
        </View>

        {/* Impact: the two numbers that matter big, the rest in one line. */}
        <View style={styles.stats}>
          <View style={[styles.stat, { borderColor: C.border, borderWidth: 1 }]}>
            <Text style={[styles.statNum, { color: C.txt }]}>{(me?.points ?? 0).toLocaleString()}</Text>
            <Text style={[styles.statLabel, { color: C.txt2 }]}>points</Text>
          </View>
          <View style={[styles.stat, { borderColor: C.border, borderWidth: 1 }]}>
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

        {/* Causes you've supported */}
        <SectionTitle title="Causes you've supported" />
        {causes.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>
            Check in at businesses to see the causes your support goes to.
          </Text>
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

        {/* Causes you follow */}
        <SectionTitle
          title="Causes you follow"
          action={followed.length ? "Manage" : "Follow"}
          onAction={() => router.push("/causes")}
        />
        {followed.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>
            Follow causes to get alerts when new businesses join near you.
          </Text>
        ) : (
          <View style={styles.chips}>
            {followed.map((c) => (
              <View key={c.id} style={[styles.followChip, { borderColor: C.border }]}>
                <Text style={[styles.causeText, { color: C.txt }]}>#{c.name}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Businesses you've supported */}
        <SectionTitle title="Businesses you've supported" />
        {supported.length === 0 ? (
          <TouchableOpacity
            onPress={() => router.push("/checkin")}
            activeOpacity={0.82}
            style={[styles.cta, { borderColor: C.border }]}
          >
            <Text style={[styles.ctaText, { color: C.txt }]}>Make your first check-in</Text>
          </TouchableOpacity>
        ) : (
          supported
            .slice(0, 20)
            .map(({ business, count }) =>
              businessRow(
                business,
                [
                  `${count} check-in${count === 1 ? "" : "s"}`,
                  getCityState(business.location?.address ?? undefined),
                ]
                  .filter(Boolean)
                  .join(" · "),
              ),
            )
        )}

        {/* Businesses you added */}
        {added.length > 0 && (
          <>
            <SectionTitle title="Businesses you added" />
            {/* Same cards as Explore's "Near you" list. */}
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

/** A section title with the blue dot, as on Explore and the Board, and an optional link on the right. */
function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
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

const AVATAR_SIZE = 96;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  identity: { alignItems: "center", paddingHorizontal: 18, paddingTop: 4 },
  avatarRing: { padding: 4, borderRadius: AVATAR_SIZE / 2 + 7, borderWidth: 3 },
  name: { fontFamily: "Roobert-Bold", fontSize: 26, letterSpacing: -0.8, marginTop: 12 },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  city: { fontFamily: "Roobert-Medium", fontSize: 14 },
  bio: { fontFamily: "Roobert-Regular", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 8 },
  editFab: {
    position: "absolute",
    right: 2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  stats: { flexDirection: "row", gap: 8, paddingHorizontal: 10, marginTop: 22 },
  stat: { flex: 1, paddingVertical: 18, paddingHorizontal: 18, borderRadius: 24 },
  statNum: { fontFamily: "Roobert-Bold", fontSize: 34, letterSpacing: -1.4 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statDot: { width: 7, height: 7, borderRadius: 4 },
  statLabel: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  statLine: { fontFamily: "Roobert-Medium", fontSize: 13, textAlign: "center", marginTop: 14 },
  statLineNum: { fontFamily: "Roobert-Bold" },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 28, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  section: { flexShrink: 1, fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: "auto" },
  seeAllText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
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
  rankPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  rankDot: { width: 7, height: 7, borderRadius: 4 },
  rankText: { fontFamily: "Roobert-SemiBold", fontSize: 12, letterSpacing: -0.1 },
});
