import { ALL_BUSINESSES, CAUSE_TAGS, ME_QUERY, UNREAD_NOTIFICATION_COUNT } from "@/app/apollo/queries/general";
import { CauseGroupModal } from "@/components/home/CauseGroupModal";
import { FilterItem, FilterPillsRow } from "@/components/home/FilterPillsRow";
import { Avatar } from "@/components/ui/Avatar";
import { allCauseTagGroups, CAUSE_TAG_GROUP_LABELS, CauseTagGroup } from "@/constants/causeTagGroups";
import { CAUSE_TAG_IMAGES } from "@/constants/causeTagImages";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { haversineKm } from "@/lib/geo";
import { formatDistance, isLiveStory } from "@/lib/proof";
import { formatTagLabel } from "@/lib/tagName";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { Bell, ChevronRight, MapPin, RotateCw, Search, Store, Tag } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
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
  posts?: { id: string; type?: string | null; media?: string | null; createdAt?: string | null }[] | null;
}

const CAUSE_PILLS: FilterItem[] = allCauseTagGroups().map((g) => ({
  id: g.group,
  label: g.label,
  imageSource: CAUSE_TAG_IMAGES[g.label],
  Icon: Tag,
}));

const NEAR_LIMIT = 15;

export default function DiscoverScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();

  const [address, setAddress] = useState("Finding your location…");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeCause, setActiveCause] = useState<CauseTagGroup | null>(null);
  const [openCauseGroup, setOpenCauseGroup] = useState<CauseTagGroup | null>(null);
  const [now] = useState(() => Date.now());

  const { data: meData } = useQuery<{ me: { pfp?: string; name?: string } }>(ME_QUERY);
  const { data: bizData, refetch, networkStatus } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: causeData } = useQuery<{ causeTags: { id: string; group: string }[] }>(CAUSE_TAGS);
  const { data: unreadData } = useQuery<{ unreadNotificationCount: number }>(UNREAD_NOTIFICATION_COUNT);
  const hasUnread = (unreadData?.unreadNotificationCount ?? 0) > 0;

  const refreshLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setAddress("Location off — showing all businesses");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const [r] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const line = [r?.city ?? r?.subregion, r?.region].filter(Boolean).join(", ");
      setAddress(line || "Near you");
    } catch {
      setAddress("Couldn't get your location");
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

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

  // Nearest first when we know where you are; otherwise the order the API gave.
  const ranked = useMemo(() => {
    const rows = withCoords.map((b) => ({
      business: b.business,
      meters: coords ? haversineKm(coords.lat, coords.lng, b.lat, b.lng) * 1000 : null,
      liveCount: (b.business.posts ?? []).filter((p) => isLiveStory(p, now)).length,
    }));
    if (coords) rows.sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));
    return rows;
  }, [withCoords, coords, now]);

  const today = useMemo(() => ranked.filter((r) => r.liveCount > 0).slice(0, 12), [ranked]);
  const near = useMemo(() => ranked.slice(0, NEAR_LIMIT), [ranked]);

  const firstName = meData?.me?.name?.split(" ")[0];

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: C.txt }]}>Discover</Text>
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              refreshLocation();
            }}
            activeOpacity={0.82}
            style={styles.locRow}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <MapPin size={12} color={C.txt3} strokeWidth={2} />
            <Text style={[styles.locText, { color: C.txt3 }]} numberOfLines={1}>{address}</Text>
            <RotateCw size={11} color={C.txt3} strokeWidth={2} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          onPress={() => router.push("/notifications")}
          activeOpacity={0.82}
          style={[styles.iconBtn, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <Bell size={16} color={C.txt} strokeWidth={1.8} />
          {hasUnread && <View style={[styles.pip, { backgroundColor: C.txt, borderColor: C.card }]} />}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push("/(tabs)/profile")} activeOpacity={0.82}>
          <Avatar uri={meData?.me?.pfp} name={meData?.me?.name} size={34} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        refreshControl={
          <RefreshControl refreshing={networkStatus === 4} onRefresh={() => { refetch(); }} tintColor={C.txt3} />
        }
      >
        {/* Search → Map tab */}
        <TouchableOpacity
          onPress={() => router.push("/(tabs)/explore")}
          activeOpacity={0.85}
          style={[styles.search, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <Search size={15} color={C.txt3} strokeWidth={1.8} />
          <Text style={[styles.searchText, { color: C.txt3 }]}>Search businesses or causes</Text>
        </TouchableOpacity>

        {/* Causes */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: C.txt }]}>
            {firstName ? `What do you support, ${firstName}?` : "What do you support?"}
          </Text>
          {activeCause && (
            <TouchableOpacity
              onPress={() => setOpenCauseGroup(activeCause)}
              activeOpacity={0.82}
              style={styles.seeAll}
            >
              <Text style={[styles.seeAllText, { color: C.txt3 }]}>Browse</Text>
              <ChevronRight size={13} color={C.txt3} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
        <FilterPillsRow
          filters={CAUSE_PILLS}
          activeIds={activeCause ? [activeCause] : []}
          onToggle={(id) => {
            Haptics.selectionAsync();
            setActiveCause((cur) => (cur === id ? null : (id as CauseTagGroup)));
          }}
          rows={1}
        />

        {/* Supported today — live proof stories */}
        {today.length > 0 && (
          <>
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, { color: C.txt }]}>Supported today</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRow}>
              {today.map(({ business }) => (
                <TouchableOpacity
                  key={business.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push(`/stories/${business.id}`);
                  }}
                  activeOpacity={0.82}
                  style={styles.storyItem}
                >
                  <View style={[styles.storyRing, { borderColor: C.accent }]}>
                    <View style={[styles.storyAvatar, { backgroundColor: C.card2 }]}>
                      {business.avatar ? (
                        <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                      ) : (
                        <Store size={18} color={C.txt3} strokeWidth={1.8} />
                      )}
                    </View>
                  </View>
                  <Text style={[styles.storyName, { color: C.txt2 }]} numberOfLines={1}>{business.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        {/* Near you */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: C.txt }]}>{coords ? "Near you" : "Businesses"}</Text>
          <TouchableOpacity onPress={() => router.push("/(tabs)/explore")} activeOpacity={0.82} style={styles.seeAll}>
            <Text style={[styles.seeAllText, { color: C.txt3 }]}>Map</Text>
            <ChevronRight size={13} color={C.txt3} strokeWidth={2} />
          </TouchableOpacity>
        </View>
        {near.length === 0 ? (
          <View style={[styles.empty, { borderColor: C.border }]}>
            <Text style={[styles.emptyText, { color: C.txt3 }]}>
              {activeCause
                ? `No ${CAUSE_TAG_GROUP_LABELS[activeCause].toLowerCase()} businesses yet`
                : "No businesses yet"}
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/add-business")}
              activeOpacity={0.82}
              style={[styles.emptyBtn, { backgroundColor: C.accent }]}
            >
              <Text style={[styles.emptyBtnText, { color: C.accentInv }]}>Add a business</Text>
            </TouchableOpacity>
          </View>
        ) : (
          near.map(({ business, meters, liveCount }) => {
            const causes = (business.tags ?? []).filter((t) => t.status !== "DISPUTED").slice(0, 2);
            return (
              <TouchableOpacity
                key={business.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(`/business/${business.id}`);
                }}
                activeOpacity={0.82}
                style={[styles.row, { borderBottomColor: C.border }]}
              >
                <View style={[styles.rowAvatar, { backgroundColor: C.card2 }]}>
                  {business.avatar ? (
                    <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  ) : (
                    <Store size={18} color={C.txt3} strokeWidth={1.8} />
                  )}
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
                  <Text style={[styles.rowMeta, { color: C.txt3 }]} numberOfLines={1}>
                    {[meters != null ? formatDistance(meters) : null, business.type?.find(Boolean)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  {causes.length > 0 && (
                    <View style={styles.chips}>
                      {causes.map((t) => (
                        <View key={t.tag.id} style={[styles.chip, { backgroundColor: C.pill }]}>
                          <Text style={[styles.chipText, { color: C.txt2 }]} numberOfLines={1}>
                            {formatTagLabel(t.tag.name)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
                {liveCount > 0 && (
                  <View style={[styles.live, { backgroundColor: C.accent }]}>
                    <Text style={[styles.liveText, { color: C.accentInv }]}>{liveCount} today</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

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

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 10,
  },
  title: { fontFamily: "Roobert-Bold", fontSize: 28, letterSpacing: -0.8 },
  locRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  locText: { fontFamily: "Roobert-Medium", fontSize: 12, flexShrink: 1 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  pip: {
    position: "absolute",
    top: 6,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: layout.inputHeight,
    marginHorizontal: layout.screenPadding,
    marginTop: 4,
    paddingHorizontal: 14,
    borderRadius: layout.inputRadius,
    borderWidth: layout.borderWidth,
  },
  searchText: { fontFamily: "Roobert-Regular", fontSize: 14 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.screenPadding,
    paddingTop: 22,
    paddingBottom: 10,
  },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 17, letterSpacing: -0.4, flexShrink: 1 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  storyRow: { paddingHorizontal: layout.screenPadding, gap: 14 },
  storyItem: { width: 66, alignItems: "center", gap: 6 },
  storyRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  storyAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  storyName: { fontFamily: "Roobert-Medium", fontSize: 11, maxWidth: 66 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    marginHorizontal: layout.screenPadding,
    borderBottomWidth: layout.borderWidth,
  },
  rowAvatar: {
    width: 52,
    height: 52,
    borderRadius: 12,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  rowMeta: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  chips: { flexDirection: "row", gap: 6, marginTop: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, maxWidth: 140 },
  chipText: { fontFamily: "Roobert-Medium", fontSize: 10 },
  live: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  liveText: { fontFamily: "Roobert-SemiBold", fontSize: 10 },
  empty: {
    marginHorizontal: layout.screenPadding,
    paddingVertical: 28,
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
    borderStyle: "dashed",
    alignItems: "center",
    gap: 12,
  },
  emptyText: { fontFamily: "Roobert-Medium", fontSize: 13 },
  emptyBtn: { paddingHorizontal: 18, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  emptyBtnText: { fontFamily: "Roobert-Bold", fontSize: 13 },
});
