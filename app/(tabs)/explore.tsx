import { ALL_BUSINESSES, CAUSE_TAGS, LEADERBOARD_BUSINESSES_BY_POINTS, ME_QUERY } from "@/app/apollo/queries/general";
import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { CategoryGrid, CategoryItem } from "@/components/explore/CategoryGrid";
import { ExploreMap, MapPlace } from "@/components/explore/ExploreMap";
import { FeatureBadge, FeatureCard } from "@/components/explore/FeatureCard";
import { ChipRow } from "@/components/ui/ChipRow";
import { LoadError } from "@/components/ui/LoadError";
import { TabHeader, tabHeaderHeight } from "@/components/ui/TabHeader";
import { allCauseTagGroups, type CauseTagGroup } from "@/constants/causeTagGroups";
import { CAUSE_GROUP_ICONS } from "@/constants/causeIcons";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useMyLocation } from "@/hooks/useMyLocation";
import { boardEntries, BoardEntryLike, boardRanks } from "@/lib/board";
import { haversineKm } from "@/lib/geo";
import type { StoryLike } from "@/lib/proof";
import { formatTagLabel } from "@/lib/tagName";
import { isVerified } from "@/lib/verified";
import { useQuery } from "@apollo/client/react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { BadgeCheck, Bell, MapPin, Plus, Search, Sparkle, Trophy, X } from "lucide-react-native";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Keyboard,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface ExploreBusiness extends CardBusiness {
  ratings?: number | null;
  posts?: StoryLike[] | null;
  createdAt?: string | null;
  isFollowingBusiness?: boolean | null;
}

/** The bottom row of tiles: ways to browse, after the causes. */
const LIST_TILES: CategoryItem[] = [
  { id: "list:top", label: "Top this week", Icon: Trophy },
  { id: "list:new", label: "New", Icon: Sparkle },
  { id: "list:verified", label: "Verified", Icon: BadgeCheck },
  { id: "list:following", label: "Following", Icon: Bell },
];

/** Whether a business belongs under the chosen tile ("group:OWNERSHIP", "list:new", …). */
function matchesTopic(
  b: ExploreBusiness,
  topic: string | null,
  ctx: { groupOfTag: Map<string, string>; rankById: Map<string, number>; now: number },
): boolean {
  if (!topic) return true;
  if (topic.startsWith("group:")) {
    const group = topic.slice("group:".length);
    return liveTags(b).some((t) => ctx.groupOfTag.get(String(t.causeTagId)) === group);
  }
  switch (topic) {
    case "list:top":
      return ctx.rankById.has(String(b.id));
    case "list:new":
      return !!b.createdAt && ctx.now - new Date(b.createdAt).getTime() < NEW_DAYS * DAY_MS;
    case "list:verified":
      return isVerified(b);
    case "list:following":
      return !!b.isFollowingBusiness;
    default:
      return true;
  }
}

/** "New" means added in the last this-many days. */
const NEW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RECOMMENDED = 10;
/** Top this many by check-ins this week get the "Top this week" badge. */
const TOP_BADGES = 3;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Search row and topic chips, as they float over the map below the header. */
const CONTROLS_HEIGHT = 46 + 12 + 38 + 12;

const liveTags = (b: CardBusiness) => (b.tags ?? []).filter((t) => t.status !== "DISPUTED");

/** Case-insensitive match against name, categories, cause tags and address. */
function matchesQuery(b: CardBusiness, needle: string): boolean {
  if (!needle) return true;
  return [
    b.name,
    ...(b.type ?? []),
    ...liveTags(b).flatMap((t) => [t.tag.name, formatTagLabel(t.tag.name)]),
    b.location?.address,
  ].some((v) => (v ?? "").toLowerCase().includes(needle));
}

/**
 * Explore: where you are, a search, cause and category tiles, then a row of
 * recommended spots and every business near you. The header's list/map pill
 * shows the same results on a map.
 */
/** A section title with Home's blue dot in front, like "• welcome back". */
function SectionTitle({ title }: { title: string }) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.section, { color: C.txt }]} numberOfLines={1}>{title}</Text>
    </View>
  );
}

export default function ExploreScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { coords, city, refresh } = useMyLocation();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  // Kept in the route so the tab bar can tell the map is open.
  const { view } = useLocalSearchParams<{ view?: string }>();
  const mapOpen = view === "map";
  const [now] = useState(() => Date.now());

  const { data, error, refetch, networkStatus } = useQuery<{ allBusinesses: ExploreBusiness[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: meData } = useQuery<{
    me: { name?: string | null; followingCauses?: { id: string }[] | null } | null;
  }>(ME_QUERY);
  const firstName = meData?.me?.name?.trim().split(/\s+/)[0] ?? null;
  const { data: causeData } = useQuery<{ causeTags: { id: string; group: CauseTagGroup }[] }>(CAUSE_TAGS);
  const businesses = useMemo(() => data?.allBusinesses ?? [], [data]);
  const withCoords = useBusinessesWithCoords(businesses);

  // The weekly board's order (same query and city as the Board tab), for "Top this week".
  const { data: boardData } = useQuery<{ leaderboardBusinessesByPoints: BoardEntryLike[] }>(
    LEADERBOARD_BUSINESSES_BY_POINTS,
    { variables: { period: "7d", take: 100 } },
  );
  const rankById = useMemo(
    () => boardRanks(boardEntries(boardData?.leaderboardBusinessesByPoints ?? [], city)),
    [boardData, city],
  );
  // Which cause group each tag belongs to, for the group tiles.
  const groupOfTag = useMemo(
    () => new Map((causeData?.causeTags ?? []).map((t) => [String(t.id), t.group])),
    [causeData],
  );

  // Top row: every cause group. Bottom row: lists (the board, new, verified, following).
  const tileRows = useMemo<CategoryItem[][]>(
    () => [
      // No "All" tile: tapping the chosen tile again shows everything.
      [
        ...allCauseTagGroups().map((g) => ({
          id: `group:${g.group}`,
          label: g.label,
          Icon: CAUSE_GROUP_ICONS[g.group],
        })),
      ],
      LIST_TILES,
    ],
    [],
  );
  const chips = useMemo(
    () =>
      tileRows.flat().filter((c) => c.id !== null).map((c) => ({ id: c.id as string, label: c.label, Icon: c.Icon })),
    [tileRows],
  );

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const followed = new Set((meData?.me?.followingCauses ?? []).map((c) => String(c.id)));
    const position = new Map(withCoords.map((w) => [String(w.business.id), w]));

    return businesses
      .filter((b) => {
        if (!matchesQuery(b, needle)) return false;
        return matchesTopic(b, topic, { groupOfTag, rankById, now });
      })
      .map((business) => {
        const at = position.get(String(business.id));
        return {
          business,
          meters: coords && at ? haversineKm(coords.lat, coords.lng, at.lat, at.lng) * 1000 : null,
          forYou: liveTags(business).some((t) => followed.has(String(t.causeTagId))),
          week: (business.checkins ?? []).filter((c) => now - new Date(c.createdAt).getTime() < WEEK_MS).length,
        };
      })
      // The board in rank order, new ones newest first; otherwise causes you
      // follow first and everything else nearest first.
      .sort(
        (a, b) =>
          (topic === "list:top"
            ? (rankById.get(String(a.business.id)) ?? 0) - (rankById.get(String(b.business.id)) ?? 0)
            : topic === "list:new"
              ? (b.business.createdAt ?? "").localeCompare(a.business.createdAt ?? "")
              : 0) ||
          (topic ? 0 : Number(b.forYou) - Number(a.forYou)) ||
          (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE),
      );
  }, [businesses, withCoords, coords, meData, query, topic, now, groupOfTag, rankById]);

  const filtering = !!query.trim() || !!topic;

  // Causes you follow, then the most supported this week, then nearest.
  const recommended = useMemo(() => {
    if (filtering) return [];
    const topIds = new Set(
      [...rows]
        .filter((r) => r.week > 0)
        .sort((a, b) => b.week - a.week)
        .slice(0, TOP_BADGES)
        .map((r) => String(r.business.id)),
    );
    return [...rows]
      .sort(
        (a, b) =>
          Number(b.forYou) - Number(a.forYou) ||
          b.week - a.week ||
          (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE),
      )
      .slice(0, MAX_RECOMMENDED)
      .map((r) => ({
        ...r,
        badge: (topIds.has(String(r.business.id)) ? "top" : r.forYou ? "causes" : null) as FeatureBadge | null,
      }));
  }, [rows, filtering]);

  const places = useMemo<MapPlace[]>(() => {
    const matching = new Map(rows.map((r) => [String(r.business.id), r]));
    return withCoords.map(({ business, lat, lng }) => {
      const row = matching.get(String(business.id));
      return { business, lat, lng, meters: row?.meters ?? null, matches: !!row };
    });
  }, [rows, withCoords]);

  const showMap = mapOpen && !(error && !data);

  // Android's back button returns to the list first.
  useFocusEffect(
    useCallback(() => {
      if (!showMap) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        router.setParams({ view: undefined });
        return true;
      });
      return () => sub.remove();
    }, [showMap]),
  );

  const onRefresh = () => {
    refetch();
    refresh();
  };

  const searchField = (withButton: boolean) => (
    <View style={[styles.search, withButton && styles.searchLarge, { backgroundColor: C.card }]}>
      <Search size={19} color={C.txt2} strokeWidth={2.2} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search businesses, causes"
        placeholderTextColor={C.txt3}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.searchInput, { color: C.txt }]}
      />
      {query.length > 0 && (
        <TouchableOpacity
          onPress={() => setQuery("")}
          activeOpacity={0.82}
          accessibilityLabel="Clear search"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <X size={17} color={C.txt2} strokeWidth={2.2} />
        </TouchableOpacity>
      )}
      {withButton ? (
        <TouchableOpacity
          onPress={() => Keyboard.dismiss()}
          activeOpacity={0.82}
          accessibilityRole="button"
          style={[styles.searchBtn, { backgroundColor: C.accent }]}
        >
          <Text style={[styles.searchBtnText, { color: C.accentInv }]}>Search</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const empty =
    error && !data ? (
      <LoadError onRetry={onRefresh} />
    ) : !data ? (
      <ActivityIndicator color={C.txt} style={styles.loader} />
    ) : (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: C.txt }]}>
          {query.trim() ? `No matches for "${query.trim()}"` : "No businesses here yet"}
        </Text>
        <Text style={[styles.emptySub, { color: C.txt2 }]}>Know one that belongs here? Add it below.</Text>
      </View>
    );

  const cardWidth = Math.round(width * 0.74);
  const listHeader = (
    <View>
      {/* Same as Home's greeting: blue dot and words on the left, where you are on the right. */}
      <View style={styles.greeting}>
        <View style={styles.greetingLeft}>
          <View style={[styles.greetingDot, { backgroundColor: C.checkin }]} />
          <Text style={[styles.greetingText, { color: C.txt2 }]} numberOfLines={1}>
            let&apos;s explore{firstName ? ", " : ""}
            {firstName ? <Text style={[styles.greetingName, { color: C.txt }]}>{firstName}</Text> : null}
          </Text>
        </View>
        <TouchableOpacity
          onPress={refresh}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={`You're in ${city ?? "your area"}. Tap to update your location.`}
          style={styles.location}
        >
          <MapPin size={15} color={C.bg} fill={C.txt} strokeWidth={2} />
          <Text style={[styles.locationText, { color: C.txt }]} numberOfLines={1}>{city ?? "Near you"}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.searchRow}>{searchField(true)}</View>
      <CategoryGrid rows={tileRows} activeId={topic} onChange={setTopic} style={styles.grid} />

      {recommended.length > 0 ? (
        <>
          <SectionTitle title="Recommended" />
          <FlatList
            horizontal
            data={recommended}
            keyExtractor={(r) => String(r.business.id)}
            renderItem={({ item }) => (
              <FeatureCard
                business={item.business}
                rating={item.business.ratings}
                meters={item.meters}
                checkinsThisWeek={item.week}
                badge={item.badge}
                rank={rankById.get(String(item.business.id)) ?? null}
                width={cardWidth}
              />
            )}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + 12}
            decelerationRate="fast"
            contentContainerStyle={styles.featureRow}
          />
        </>
      ) : null}

      {data && rows.length > 0 ? (
        <SectionTitle title={filtering ? `${rows.length} ${rows.length === 1 ? "result" : "results"}` : "Near you"} />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      {showMap ? (
        <ExploreMap
          places={places}
          me={coords}
          loaded={!!data}
          topInset={tabHeaderHeight(insets.top) + CONTROLS_HEIGHT}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {/* Solid over the map, so the header reads the same on every tab. */}
      <TabHeader title="explore" dot mapToggle style={showMap ? { backgroundColor: C.bg } : undefined} />

      {showMap ? (
        <>
          <View style={styles.searchRow}>{searchField(false)}</View>
          <ChipRow chips={chips} activeId={topic} onChange={setTopic} />
        </>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => String(r.business.id)}
          renderItem={({ item }) => (
            <BusinessCard
              business={item.business}
              meters={item.meters}
              rank={rankById.get(String(item.business.id)) ?? null}
            />
          )}
          ListHeaderComponent={listHeader}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={onRefresh} tintColor={C.txt2} />}
          ListEmptyComponent={empty}
          ListFooterComponent={
            data ? (
              <TouchableOpacity
                onPress={() => router.push({ pathname: "/add-business", params: { name: query.trim() } })}
                activeOpacity={0.82}
                style={styles.add}
              >
                <Plus size={17} color={C.txt} strokeWidth={2.4} />
                <Text style={[styles.addText, { color: C.txt }]}>Add a business</Text>
              </TouchableOpacity>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  greeting: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginHorizontal: 18,
    marginTop: -6,
    marginBottom: 14,
  },
  greetingLeft: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  greetingDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  greetingText: { flexShrink: 1, fontFamily: "Roobert-Medium", fontSize: 20, letterSpacing: -0.5 },
  greetingName: { fontFamily: "Roobert-Bold" },
  location: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "45%" },
  locationText: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  searchRow: { flexDirection: "row", gap: 8, marginHorizontal: 14, marginBottom: 12 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
  },
  searchLarge: { height: 58, borderRadius: 29, paddingLeft: 20, paddingRight: 6 },
  searchInput: { flex: 1, height: "100%", fontFamily: "Roobert-Regular", fontSize: 15 },
  searchBtn: { height: 46, paddingHorizontal: 18, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  searchBtnText: { fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2 },
  grid: { marginTop: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 26, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  section: { flexShrink: 1, fontFamily: "Roobert-Bold", fontSize: 22, letterSpacing: -0.6 },
  featureRow: { paddingHorizontal: 14, gap: 12 },
  loader: { marginTop: 60 },
  empty: { alignItems: "center", paddingHorizontal: 40, paddingVertical: 48, gap: 6 },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4, textAlign: "center" },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 14, textAlign: "center" },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 52 },
  addText: { fontFamily: "Roobert-SemiBold", fontSize: 15 },
});
