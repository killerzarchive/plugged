import { ALL_BUSINESSES, CAUSE_TAGS, LEADERBOARD_BUSINESSES_BY_POINTS, ME_QUERY } from "@/app/apollo/queries/general";
import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { ProofPost, ProofPostData } from "@/components/feed/ProofPost";
import { ChipRow } from "@/components/ui/ChipRow";
import { LoadError } from "@/components/ui/LoadError";
import { TabHeader } from "@/components/ui/TabHeader";
import { allCauseTagGroups } from "@/constants/causeTagGroups";
import { CAUSE_GROUP_ICONS } from "@/constants/causeIcons";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useMyLocation } from "@/hooks/useMyLocation";
import { boardEntries, BoardEntryLike, boardRanks } from "@/lib/board";
import { haversineKm } from "@/lib/geo";
import { isLiveStory } from "@/lib/proof";
import { useQuery } from "@apollo/client/react";
import { LinearGradient } from "expo-linear-gradient";
import { router, useIsFocused } from "expo-router";
import { ChevronRight, MapPin } from "lucide-react-native";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ListViewToken,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Business extends CardBusiness {
  isFollowingBusiness?: boolean | null;
  posts?: {
    id: string;
    type?: string | null;
    media?: string | null;
    createdAt?: string | null;
    author?: { id: string; name: string; pfp?: string | null } | null;
    mediaType?: string | null;
    poster?: string | null;
    via?: {
      id: string;
      media?: string | null;
      mediaType?: string | null;
      poster?: string | null;
      author?: { id: string; name: string } | null;
    } | null;
  }[] | null;
}

/** A post counts as on screen (and plays its video) when most of it is showing. */
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

const CAUSE_CHIPS = allCauseTagGroups().map((g) => ({
  id: g.group as string,
  label: g.label,
  Icon: CAUSE_GROUP_ICONS[g.group],
}));
const NEAR_LIMIT = 20;


/** Home: today's proof check-ins as cards, then businesses near you. */
export default function HomeScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { coords, city, refresh } = useMyLocation();
  const { data: meData } = useQuery<{ me: { id: string; name?: string | null } | null }>(ME_QUERY);
  const firstName = meData?.me?.name?.trim().split(/\s+/)[0] ?? null;
  const where = city ?? (coords ? "Near you" : "Location off");
  const [group, setGroup] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // The one post on screen plays its video; none play while you're on another tab.
  const focused = useIsFocused();
  const [visibleId, setVisibleId] = useState<string | null>(null);
  // FlatList needs this to stay the same function, so it only sets state.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems[0]?.item as ProofPostData | undefined;
    setVisibleId(first ? String(first.id) : null);
  }, []);

  const { data, error, refetch, networkStatus } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: causeData } = useQuery<{ causeTags: { id: string; group: string }[] }>(CAUSE_TAGS);

  const onRefresh = () => {
    setNow(Date.now());
    refetch();
    refresh();
  };

  // The chosen group's tags, so the feed shows businesses with any of them.
  const groupTagIds = useMemo(
    () =>
      new Set(
        (causeData?.causeTags ?? []).filter((t) => t.group === group).map((t) => String(t.id)),
      ),
    [group, causeData],
  );

  const businesses = useMemo(() => {
    const all = data?.allBusinesses ?? [];
    if (!group) return all;
    return all.filter((b) =>
      (b.tags ?? []).some((t) => t.status !== "DISPUTED" && groupTagIds.has(String(t.causeTagId))),
    );
  }, [data, group, groupTagIds]);

  const withCoords = useBusinessesWithCoords(businesses);
  const metersById = useMemo(() => {
    const m = new Map<string, number>();
    if (coords) {
      for (const b of withCoords) {
        m.set(String(b.business.id), haversineKm(coords.lat, coords.lng, b.lat, b.lng) * 1000);
      }
    }
    return m;
  }, [withCoords, coords]);

  // Same query and city as the Board tab, so "placed #N" matches what the Board shows.
  const { data: boardData } = useQuery<{ leaderboardBusinessesByPoints: BoardEntryLike[] }>(
    LEADERBOARD_BUSINESSES_BY_POINTS,
    { variables: { period: "7d", take: 100 } },
  );
  const rankById = useMemo(
    () => boardRanks(boardEntries(boardData?.leaderboardBusinessesByPoints ?? [], city)),
    [boardData, city],
  );

  const feed = useMemo<ProofPostData[]>(() => {
    const position = new Map(withCoords.map((w) => [String(w.business.id), { lat: w.lat, lng: w.lng }]));
    const posts: ProofPostData[] = [];
    for (const b of businesses) {
      for (const p of b.posts ?? []) {
        if (!isLiveStory(p, now) || !p.media || !p.createdAt) continue;
        posts.push({
          id: String(p.id),
          media: p.media,
          mediaType: p.mediaType ?? null,
          poster: p.poster ?? null,
          createdAt: p.createdAt,
          author: p.author,
          business: b,
          meters: metersById.get(String(b.id)) ?? null,
          rank: rankById.get(String(b.id)) ?? null,
          via: p.via ?? null,
          coords: position.get(String(b.id)) ?? null,
        });
      }
    }
    return posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [businesses, withCoords, metersById, rankById, now]);

  // Nearest first; businesses without a known location go last, never hidden.
  const near = useMemo(
    () =>
      businesses
        .map((business) => ({ business, meters: metersById.get(String(business.id)) ?? null }))
        .sort((a, b) => (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE))
        .slice(0, NEAR_LIMIT),
    [businesses, metersById],
  );

  const empty =
    error && !data ? (
      <LoadError onRetry={onRefresh} />
    ) : !data ? (
      <ActivityIndicator color={C.txt} style={styles.loader} />
    ) : (
      <View style={[styles.empty, { backgroundColor: C.card }]}>
        <Text style={[styles.emptyTitle, { color: C.txt }]}>No check-ins yet today</Text>
        <Text style={[styles.emptySub, { color: C.txt2 }]}>
          Snap your bag or receipt at a business you support. It shows here for 24 hours.
        </Text>
      </View>
    );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      <TabHeader title="plugged" dot />
      <View style={styles.greeting}>
        <View style={styles.welcomeRow}>
          <View style={[styles.welcomeDot, { backgroundColor: C.checkin }]} />
          <Text style={[styles.welcome, { color: C.txt2 }]} numberOfLines={1}>
            welcome back{firstName ? ", " : ""}
            {firstName ? <Text style={[styles.welcomeName, { color: C.txt }]}>{firstName}</Text> : null}
          </Text>
        </View>
        <TouchableOpacity
          onPress={refresh}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={`You're in ${where}. Tap to update your location.`}
          style={styles.location}
        >
          <MapPin size={15} color={C.bg} fill={C.txt} strokeWidth={2} />
          <Text style={[styles.locationText, { color: C.txt }]} numberOfLines={1}>{where}</Text>
        </TouchableOpacity>
      </View>
      <ChipRow chips={CAUSE_CHIPS} activeId={group} onChange={setGroup} />

      <View style={styles.listWrap}>
        <FlatList
          data={feed}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <ProofPost post={item} now={now} active={focused && item.id === visibleId} />}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY}
          // Each post holds a live map, so keep few off-screen posts mounted.
          initialNumToRender={3}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={onRefresh} tintColor={C.txt2} />}
          ListEmptyComponent={empty}
          ListFooterComponent={
            near.length > 0 ? (
              <View>
                <View style={styles.sectionHead}>
                  <Text style={[styles.sectionTitle, { color: C.txt }]} numberOfLines={1}>
                    {city ? `near ${city}` : coords ? "near you" : "businesses"}
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/explore")}
                    activeOpacity={0.82}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.seeAll}
                  >
                    <Text style={[styles.seeAllText, { color: C.txt2 }]}>See all</Text>
                    <ChevronRight size={15} color={C.txt2} strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>
                {near.map(({ business, meters }) => (
                  <BusinessCard key={business.id} business={business} meters={meters} />
                ))}
              </View>
            ) : undefined
          }
        />
        {/* Posts fade into black as they scroll up under the chips. */}
        <LinearGradient colors={[C.bg, `${C.bg}00`]} style={styles.topFade} pointerEvents="none" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listWrap: { flex: 1 },
  topFade: { position: "absolute", left: 0, right: 0, top: 0, height: 28 },
  greeting: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    marginTop: -6,
    marginBottom: 14,
    gap: 12,
  },
  welcome: { flexShrink: 1, fontFamily: "Roobert-Medium", fontSize: 20, letterSpacing: -0.5 },
  welcomeRow: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  // Nudged down to the middle of the lowercase letters, not the line box.
  welcomeDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  welcomeName: { fontFamily: "Roobert-Bold" },
  location: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0, maxWidth: "45%" },
  locationText: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  loader: { marginTop: 60 },
  empty: { marginHorizontal: 10, padding: 22, gap: 5, borderRadius: layout.cardRadiusLg },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4 },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 14, lineHeight: 20 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 12,
  },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6, flexShrink: 1 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { fontFamily: "Roobert-Medium", fontSize: 14 },
});
