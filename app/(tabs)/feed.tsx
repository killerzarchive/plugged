import { ALL_BUSINESSES, CAUSE_TAGS, ME_QUERY, UNREAD_NOTIFICATION_COUNT } from "@/app/apollo/queries/general";
import { ProofPost, ProofPostData } from "@/components/feed/ProofPost";
import { CauseGroupModal } from "@/components/home/CauseGroupModal";
import { FilterItem, FilterPillsRow } from "@/components/home/FilterPillsRow";
import { Avatar } from "@/components/ui/Avatar";
import { LoadError } from "@/components/ui/LoadError";
import { allCauseTagGroups, CAUSE_TAG_GROUP_LABELS, CauseTagGroup } from "@/constants/causeTagGroups";
import { CAUSE_TAG_IMAGES } from "@/constants/causeTagImages";
import { layout, squircle } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { haversineKm } from "@/lib/geo";
import { formatDistance, isLiveStory } from "@/lib/proof";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { Bell, Camera, ChevronRight, Search, Store, Tag } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Business {
  id: string;
  name: string;
  avatar?: string | null;
  type?: (string | null)[] | null;
  location?: { latitude?: number | null; longitude?: number | null; address?: string | null } | null;
  tags?: { causeTagId: string; status?: string | null; tag: { id: string; name: string } }[] | null;
  posts?: {
    id: string;
    type?: string | null;
    media?: string | null;
    createdAt?: string | null;
    author?: { id: string; name: string; pfp?: string | null } | null;
  }[] | null;
}

const CAUSE_PILLS: FilterItem[] = allCauseTagGroups().map((g) => ({
  id: g.group,
  label: g.label,
  imageSource: CAUSE_TAG_IMAGES[g.label],
  Icon: Tag,
}));

const NEAR_LIMIT = 20;

/**
 * Discover — a Threads/BeReal-style feed of today's proof check-ins,
 * filtered by cause, with nearby businesses underneath.
 */
export default function DiscoverScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();

  const [city, setCity] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeCause, setActiveCause] = useState<CauseTagGroup | null>(null);
  const [openCauseGroup, setOpenCauseGroup] = useState<CauseTagGroup | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const { data: meData } = useQuery<{ me: { pfp?: string; name?: string } }>(ME_QUERY);
  const { data: bizData, error: bizError, refetch, networkStatus } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: causeData } = useQuery<{ causeTags: { id: string; group: string }[] }>(CAUSE_TAGS);
  const { data: unreadData } = useQuery<{ unreadNotificationCount: number }>(UNREAD_NOTIFICATION_COUNT);
  const hasUnread = (unreadData?.unreadNotificationCount ?? 0) > 0;

  const loadLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const [r] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      setCity(r?.city ?? r?.subregion ?? null);
    } catch {}
  }, []);

  useEffect(() => {
    loadLocation();
  }, [loadLocation]);

  const onRefresh = () => {
    setNow(Date.now());
    refetch();
    loadLocation();
  };

  const allBusinesses = useMemo(() => bizData?.allBusinesses ?? [], [bizData]);

  const causeTagIds = useMemo(() => {
    if (!activeCause) return null;
    return new Set(
      (causeData?.causeTags ?? []).filter((t) => t.group === activeCause).map((t) => String(t.id)),
    );
  }, [activeCause, causeData]);

  const businesses = useMemo(
    () =>
      causeTagIds
        ? allBusinesses.filter((b) => (b.tags ?? []).some((t) => causeTagIds.has(String(t.causeTagId))))
        : allBusinesses,
    [allBusinesses, causeTagIds],
  );

  const withCoords = useBusinessesWithCoords(businesses);
  const metersById = useMemo(() => {
    const m = new Map<string, number>();
    if (coords) {
      for (const b of withCoords) m.set(String(b.business.id), haversineKm(coords.lat, coords.lng, b.lat, b.lng) * 1000);
    }
    return m;
  }, [withCoords, coords]);

  // Today's proof posts, newest first.
  const feed = useMemo<ProofPostData[]>(() => {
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
        });
      }
    }
    return posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [businesses, metersById, now]);

  const near = useMemo(() => {
    const rows = withCoords.map((b) => ({ business: b.business, meters: metersById.get(String(b.business.id)) ?? null }));
    if (coords) rows.sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));
    // Businesses we can't place on the map still belong in the list.
    const located = new Set(withCoords.map((b) => String(b.business.id)));
    const unlocated = businesses
      .filter((b) => !located.has(String(b.id)))
      .map((business) => ({ business, meters: null }));
    return [...rows.slice(0, NEAR_LIMIT), ...unlocated.slice(0, NEAR_LIMIT)];
  }, [withCoords, businesses, metersById, coords]);

  const me = meData?.me;
  const firstName = me?.name?.split(" ")[0];

  const header = (
    <View>
      {/* Composer prompt — Threads' "What's new?" row */}
      <TouchableOpacity
        onPress={() => {
          Haptics.selectionAsync();
          router.push("/(tabs)/checkin");
        }}
        activeOpacity={0.82}
        style={[styles.composer, { borderBottomColor: C.border }]}
      >
        <Avatar uri={me?.pfp} name={me?.name} size={40} />
        <View style={styles.flex}>
          <Text style={[styles.composerName, { color: C.txt }]}>{firstName ?? "You"}</Text>
          <Text style={[styles.composerPrompt, { color: C.txt3 }]}>Who did you support today?</Text>
        </View>
        <View style={[styles.composerBtn, { backgroundColor: C.accent }]}>
          <Camera size={15} color={C.accentInv} strokeWidth={2} />
          <Text style={[styles.composerBtnText, { color: C.accentInv }]}>Proof</Text>
        </View>
      </TouchableOpacity>

      {/* Cause filters */}
      <View style={styles.filters}>
        <FilterPillsRow
          filters={CAUSE_PILLS}
          activeIds={activeCause ? [activeCause] : []}
          onToggle={(id) => {
            Haptics.selectionAsync();
            setActiveCause((cur) => (cur === id ? null : (id as CauseTagGroup)));
          }}
          rows={1}
        />
      </View>

      <View style={[styles.sectionHead, { borderBottomColor: C.border }]}>
        <Text style={[styles.sectionTitle, { color: C.txt }]}>
          {activeCause ? CAUSE_TAG_GROUP_LABELS[activeCause] : city ? `Today in ${city}` : "Today"}
        </Text>
        {activeCause ? (
          <TouchableOpacity onPress={() => setOpenCauseGroup(activeCause)} activeOpacity={0.82} style={styles.seeAll}>
            <Text style={[styles.seeAllText, { color: C.txt3 }]}>All businesses</Text>
            <ChevronRight size={13} color={C.txt3} strokeWidth={2} />
          </TouchableOpacity>
        ) : (
          <Text style={[styles.seeAllText, { color: C.txt3 }]}>
            {feed.length} {feed.length === 1 ? "check-in" : "check-ins"}
          </Text>
        )}
      </View>
    </View>
  );

  const emptyFeed = (
    <View style={[styles.empty, { borderBottomColor: C.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: C.card, borderColor: C.border }]}>
        <Camera size={22} color={C.txt} strokeWidth={1.6} />
      </View>
      <Text style={[styles.emptyTitle, { color: C.txt }]}>No proof yet today</Text>
      <Text style={[styles.emptySub, { color: C.txt3 }]}>
        Snap your bag or receipt at a business you support. It shows here for 24 hours.
      </Text>
      <TouchableOpacity
        onPress={() => router.push("/(tabs)/checkin")}
        activeOpacity={0.82}
        style={[styles.primaryBtn, { backgroundColor: C.accent }]}
      >
        <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>Be the first</Text>
      </TouchableOpacity>
    </View>
  );

  const footer = (
    <View>
      <View style={[styles.sectionHead, { borderBottomColor: C.border }]}>
        <Text style={[styles.sectionTitle, { color: C.txt }]}>{coords ? "Near you" : "Businesses"}</Text>
        <TouchableOpacity onPress={() => router.push("/(tabs)/explore")} activeOpacity={0.82} style={styles.seeAll}>
          <Text style={[styles.seeAllText, { color: C.txt3 }]}>Map</Text>
          <ChevronRight size={13} color={C.txt3} strokeWidth={2} />
        </TouchableOpacity>
      </View>
      {near.map(({ business, meters }) => (
        <TouchableOpacity
          key={business.id}
          onPress={() => {
            Haptics.selectionAsync();
            router.push(`/business/${business.id}`);
          }}
          activeOpacity={0.82}
          style={[styles.bizRow, { borderBottomColor: C.border }]}
        >
          <View style={[styles.bizAvatar, { backgroundColor: C.card2, borderColor: C.border }]}>
            {business.avatar ? (
              <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Store size={18} color={C.txt3} strokeWidth={1.8} />
            )}
          </View>
          <View style={styles.flex}>
            <Text style={[styles.bizName, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
            <Text style={[styles.bizMeta, { color: C.txt3 }]} numberOfLines={1}>
              {[meters != null ? formatDistance(meters) : null, business.type?.find(Boolean)].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <View style={[styles.smallBtn, { borderColor: C.border }]}>
            <Text style={[styles.smallBtnText, { color: C.txt }]}>View</Text>
          </View>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        onPress={() => router.push("/add-business")}
        activeOpacity={0.82}
        style={[styles.addRow, { borderColor: C.border }]}
      >
        <Text style={[styles.addText, { color: C.txt2 }]}>Missing a business? Add it</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      {/* Top bar — centered wordmark like Threads */}
      <View style={[styles.topBar, { paddingTop: insets.top + 6, borderBottomColor: C.border }]}>
        <TouchableOpacity
          onPress={() => router.push("/(tabs)/explore")}
          activeOpacity={0.82}
          style={[styles.iconBtn, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <Search size={17} color={C.txt} strokeWidth={1.8} />
        </TouchableOpacity>
        <Text style={[styles.wordmark, { color: C.txt }]}>plugged</Text>
        <TouchableOpacity
          onPress={() => router.push("/notifications")}
          activeOpacity={0.82}
          style={[styles.iconBtn, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <Bell size={17} color={C.txt} strokeWidth={1.8} />
          {hasUnread && <View style={[styles.pip, { backgroundColor: C.txt, borderColor: C.card }]} />}
        </TouchableOpacity>
      </View>

      <FlatList
        data={feed}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <ProofPost post={item} now={now} />}
        ListHeaderComponent={header}
        ListEmptyComponent={bizError && !bizData ? <LoadError onRetry={onRefresh} /> : emptyFeed}
        ListFooterComponent={footer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={onRefresh} tintColor={C.txt3} />}
      />

      <CauseGroupModal
        visible={openCauseGroup != null}
        group={openCauseGroup}
        groupLabel={openCauseGroup ? CAUSE_TAG_GROUP_LABELS[openCauseGroup] : ""}
        businesses={allBusinesses.map((b) => ({
          id: b.id,
          name: b.name,
          avatar: b.avatar ?? undefined,
          tags: b.tags ?? undefined,
        }))}
        onPressBusiness={(id) => {
          setOpenCauseGroup(null);
          router.push(`/business/${id}`);
        }}
        onClose={() => setOpenCauseGroup(null)}
      />
    </View>
  );
}

const BIZ_AVATAR = 44;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: layout.borderWidth,
  },
  wordmark: { fontFamily: "Roobert-Bold", fontSize: 24, letterSpacing: -1 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  pip: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: layout.borderWidth,
  },
  composerName: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  composerPrompt: { fontFamily: "Roobert-Regular", fontSize: 14, marginTop: 1 },
  composerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  composerBtnText: { fontFamily: "Roobert-Bold", fontSize: 13 },
  filters: { paddingTop: 14 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 12,
    borderBottomWidth: layout.borderWidth,
  },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6, flexShrink: 1 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { fontFamily: "Roobert-Medium", fontSize: 13 },
  empty: {
    alignItems: "center",
    paddingHorizontal: 40,
    paddingVertical: 36,
    gap: 8,
    borderBottomWidth: layout.borderWidth,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: squircle(56),
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4 },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 14, lineHeight: 20, textAlign: "center" },
  primaryBtn: {
    marginTop: 10,
    height: 44,
    paddingHorizontal: 22,
    borderRadius: layout.btnRadius,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: "Roobert-Bold", fontSize: 14 },
  bizRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: layout.borderWidth,
  },
  bizAvatar: {
    width: BIZ_AVATAR,
    height: BIZ_AVATAR,
    borderRadius: squircle(BIZ_AVATAR),
    borderWidth: layout.borderWidth,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  bizName: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  bizMeta: { fontFamily: "Roobert-Regular", fontSize: 13, marginTop: 2 },
  smallBtn: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  smallBtnText: { fontFamily: "Roobert-SemiBold", fontSize: 12 },
  addRow: {
    margin: 16,
    height: 48,
    borderRadius: layout.btnRadius,
    borderWidth: layout.borderWidth,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  addText: { fontFamily: "Roobert-Medium", fontSize: 14 },
});
