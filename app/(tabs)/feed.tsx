import { ALL_BUSINESSES, CAUSE_TAGS } from "@/app/apollo/queries/general";
import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { ProofPost, ProofPostData } from "@/components/feed/ProofPost";
import { ChipRow } from "@/components/ui/ChipRow";
import { LoadError } from "@/components/ui/LoadError";
import { TabHeader } from "@/components/ui/TabHeader";
import { allCauseTagGroups } from "@/constants/causeTagGroups";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useMyLocation } from "@/hooks/useMyLocation";
import { haversineKm } from "@/lib/geo";
import { isLiveStory } from "@/lib/proof";
import { useQuery } from "@apollo/client/react";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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
  }[] | null;
}

const CAUSE_CHIPS = allCauseTagGroups().map((g) => ({ id: g.group as string, label: g.label }));
const NEAR_LIMIT = 20;

/** Home: today's proof check-ins as cards, then businesses near you. */
export default function HomeScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { coords, city, refresh } = useMyLocation();
  const [group, setGroup] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const { data, error, refetch, networkStatus } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: causeData } = useQuery<{ causeTags: { id: string; group: string }[] }>(CAUSE_TAGS);

  const onRefresh = () => {
    setNow(Date.now());
    refetch();
    refresh();
  };

  const businesses = useMemo(() => {
    const all = data?.allBusinesses ?? [];
    if (!group) return all;
    const ids = new Set((causeData?.causeTags ?? []).filter((t) => t.group === group).map((t) => String(t.id)));
    return all.filter((b) => (b.tags ?? []).some((t) => t.status !== "DISPUTED" && ids.has(String(t.causeTagId))));
  }, [data, causeData, group]);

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

  const feed = useMemo<ProofPostData[]>(() => {
    const position = new Map(withCoords.map((w) => [String(w.business.id), { lat: w.lat, lng: w.lng }]));
    const posts: ProofPostData[] = [];
    for (const b of businesses) {
      for (const p of b.posts ?? []) {
        if (!isLiveStory(p, now) || !p.media || !p.createdAt) continue;
        posts.push({
          id: String(p.id),
          media: p.media,
          createdAt: p.createdAt,
          author: p.author,
          business: b,
          meters: metersById.get(String(b.id)) ?? null,
          coords: position.get(String(b.id)) ?? null,
        });
      }
    }
    return posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [businesses, withCoords, metersById, now]);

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
      <TabHeader title="plugged" />
      <ChipRow chips={CAUSE_CHIPS} activeId={group} onChange={setGroup} />

      <FlatList
        data={feed}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <ProofPost post={item} now={now} />}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
