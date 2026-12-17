import { ALL_BUSINESSES, CAUSE_TAGS, ME_QUERY, UNREAD_NOTIFICATION_COUNT } from "@/app/apollo/queries/general";
import { CategoryIconRow, CategoryItem } from "@/components/home/CategoryIconRow";
import { CauseGroupModal } from "@/components/home/CauseGroupModal";
import { FilterItem, FilterPillsRow } from "@/components/home/FilterPillsRow";
import { HomeSearchBar } from "@/components/home/HomeSearchBar";
import { LocationBar } from "@/components/home/LocationBar";
import { NearbyMiniMap } from "@/components/home/NearbyMiniMap";
import { PromoBanner } from "@/components/home/PromoBanner";
import { TrendingItem, TrendingSection } from "@/components/home/TrendingSection";
import { Divider } from "@/components/ui/Divider";
import { businessMatchesCategory, CANONICAL_CATEGORIES, getCategoryIcon } from "@/constants/businessCategories";
import { allCauseTagGroups, CAUSE_TAG_GROUP_LABELS, CauseTagGroup } from "@/constants/causeTagGroups";
import { CAUSE_TAG_IMAGES } from "@/constants/causeTagImages";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { haversineKm } from "@/lib/geo";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useQuery } from "@apollo/client/react";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { Flame, MapPin, RotateCw, Sparkles, Star, Tag } from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StatusBar, StyleSheet, View, Text, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Business {
  id: string;
  name: string;
  avatar?: string;
  type?: (string | null)[];
  createdAt?: string;
  ratings?: number;
  followersCount?: number;
  checkins?: { id: string }[];
  location?: { latitude?: number; longitude?: number; address?: string };
  tags?: { causeTagId: string; tag: { id: string; name: string } }[];
}

const CATEGORY_ROW: CategoryItem[] = CANONICAL_CATEGORIES.map((c) => ({
  id: c,
  label: c,
  Icon: getCategoryIcon(c),
}));

// Only the 5 fixed cause categories show here — individual sub-tags (e.g.
// "Latino-owned", "Supports LGBTQ+") live one level down, inside each one.
const CAUSE_GROUP_PILLS: FilterItem[] = allCauseTagGroups().map((g) => ({
  id: g.group,
  label: g.label,
  imageSource: CAUSE_TAG_IMAGES[g.label],
  Icon: Tag,
}));

// Quick filters — each narrows every section below. Only filters the data
// can actually back (there are no opening hours on Business yet).
const FILTERS: FilterItem[] = [
  { id: "top", label: "Top Rated", Icon: Star },
  { id: "nearby", label: "Within 10 km", Icon: MapPin },
  { id: "popular", label: "Popular", Icon: Flame },
  { id: "new", label: "New", Icon: Sparkles },
];

const NEARBY_KM = 10;
const NEW_DAYS = 30;

export default function FeedScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState("");
  const [address, setAddress] = useState("Your area");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeCause, setActiveCause] = useState<string | null>(null);
  const [openCauseGroup, setOpenCauseGroup] = useState<CauseTagGroup | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  // Captured once per mount — "New" only needs day-level precision.
  const [now] = useState(() => Date.now());

  const { data: meData } = useQuery<{ me: { pfp?: string; name?: string } }>(ME_QUERY);
  const { data: bizData } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES);
  const { data: causeTagsData } = useQuery<{ causeTags: { id: string; group: string }[] }>(CAUSE_TAGS);
  const { data: unreadData } = useQuery<{ unreadNotificationCount: number }>(UNREAD_NOTIFICATION_COUNT);
  const hasUnread = (unreadData?.unreadNotificationCount ?? 0) > 0;

  async function refreshLocation() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const results = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const r = results[0];
      const street = [r?.streetNumber, r?.street].filter(Boolean).join(" ");
      const cityLine = [r?.city ?? r?.subregion, r?.region].filter(Boolean).join(", ");
      const full = [street, cityLine, r?.postalCode].filter(Boolean).join(", ");
      if (full) setAddress(full);
    } catch { }
  }

  useEffect(() => {
    refreshLocation();
  }, []);

  const allBusinesses = bizData?.allBusinesses ?? [];

  // Which cause-tag ids belong to the currently active category — used to
  // filter every section below down to businesses in that cause.
  const activeCauseTagIds = useMemo(() => {
    if (!activeCause) return null;
    return new Set(
      (causeTagsData?.causeTags ?? []).filter((t) => t.group === activeCause).map((t) => String(t.id)),
    );
  }, [activeCause, causeTagsData]);

  const businesses = useMemo(() => {
    return allBusinesses.filter((b) => {
      if (
        activeCauseTagIds &&
        !(b.tags ?? []).some((bt) => activeCauseTagIds.has(String(bt.causeTagId)))
      ) {
        return false;
      }
      if (activeCategory && !businessMatchesCategory(b, activeCategory)) return false;
      if (activeFilters.includes("top") && (b.ratings ?? 0) < 4) return false;
      if (
        activeFilters.includes("popular") &&
        (b.followersCount ?? 0) + (b.checkins?.length ?? 0) === 0
      ) {
        return false;
      }
      if (activeFilters.includes("new")) {
        const created = b.createdAt ? new Date(b.createdAt).getTime() : NaN;
        if (!Number.isFinite(created) || now - created > NEW_DAYS * 86_400_000) return false;
      }
      return true;
    });
  }, [allBusinesses, activeCauseTagIds, activeCategory, activeFilters, now]);

  // Resolves a lat/lng for every business — using stored coords when real,
  // otherwise geocoding the address (cached across screens).
  const businessesWithCoordsRaw = useBusinessesWithCoords(businesses);

  // Distance filter needs resolved coords, so it's applied here rather than
  // in the plain filter above.
  const nearbyOnly = activeFilters.includes("nearby") && userCoords != null;
  const businessesWithCoords = useMemo(() => {
    if (!nearbyOnly || !userCoords) return businessesWithCoordsRaw;
    return businessesWithCoordsRaw.filter(
      (b) => haversineKm(userCoords.lat, userCoords.lng, b.lat, b.lng) <= NEARBY_KM,
    );
  }, [businessesWithCoordsRaw, nearbyOnly, userCoords]);

  // The list the Featured / Top-rated rails draw from.
  const listed = useMemo(() => {
    if (!nearbyOnly) return businesses;
    const ok = new Set(businessesWithCoords.map((b) => b.business.id));
    return businesses.filter((b) => ok.has(b.id));
  }, [businesses, businessesWithCoords, nearbyOnly]);

  // Kept separate (unfiltered) so the mini-map's marker set never churns
  // when a cause pill toggles — react-native-maps crashes intermittently
  // under the New Architecture when a MapView's markers are added/removed
  // on every render.
  const allBusinessesWithCoords = useBusinessesWithCoords(allBusinesses);

  const nearby: TrendingItem[] = useMemo(() => {
    if (!userCoords) return [];
    return [...businessesWithCoords]
      .map((b) => ({
        ...b,
        distanceKm: haversineKm(userCoords.lat, userCoords.lng, b.lat, b.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 10)
      .map(({ business: b, distanceKm }) => ({
        id: b.id,
        name: b.name,
        area: distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m away` : `${distanceKm.toFixed(1)} km away`,
        imageUri: b.avatar,
      }));
  }, [businessesWithCoords, userCoords]);

  const nearbyPins = useMemo(() => {
    if (!userCoords) return [];
    return [...allBusinessesWithCoords]
      .map((b) => ({
        ...b,
        distanceKm: haversineKm(userCoords.lat, userCoords.lng, b.lat, b.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 12)
      .map(({ business: b, lat, lng }) => ({ id: b.id, name: b.name, lat, lng }));
  }, [allBusinessesWithCoords, userCoords]);

  const featured: TrendingItem[] = useMemo(
    () =>
      [...listed]
        .sort(
          (a, b) =>
            (b.followersCount ?? 0) + (b.checkins?.length ?? 0) -
            ((a.followersCount ?? 0) + (a.checkins?.length ?? 0)),
        )
        .slice(0, 10)
        .map((b) => ({
        id: b.id,
        name: b.name,
        area: getCityState(b.location?.address) ?? undefined,
        imageUri: b.avatar,
        count: b.followersCount,
      })),
    [listed],
  );

  const topRated: TrendingItem[] = useMemo(
    () =>
      [...listed]
        .filter((b) => (b.ratings ?? 0) > 0)
        .sort((a, b) => (b.ratings ?? 0) - (a.ratings ?? 0))
        .slice(0, 10)
        .map((b, i) => ({
          id: b.id,
          name: b.name,
          area: getCityState(b.location?.address) ?? undefined,
          imageUri: b.avatar,
          rank: i + 1,
        })),
    [listed],
  );

  function openBusiness(item: TrendingItem) {
    Haptics.selectionAsync();
    router.push(`/business/${item.id}` as any);
  }

  function openExplore(params?: Record<string, string>) {
    Haptics.selectionAsync();
    router.push({ pathname: "/(tabs)/explore", params } as any);
  }

  // "All →" on a section opens that cause's sub-tag modal when a cause is
  // active, otherwise falls back to the general explore screen.
  function handleSeeAll() {
    if (activeCause) {
      Haptics.selectionAsync();
      setOpenCauseGroup(activeCause as CauseTagGroup);
    } else {
      openExplore();
    }
  }

  function toggleFilter(id: string) {
    setActiveFilters((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />

      <View style={{ paddingTop: insets.top, backgroundColor: C.bg }}>
        <LocationBar
          address={address}
          title="Feed"
          hasNotification={hasUnread}
          avatarUri={meData?.me?.pfp}
          avatarName={meData?.me?.name}
          onPressLocation={() => openExplore()}
          onPressCreate={() => {
            Haptics.selectionAsync();
            router.push("/(tabs)/create" as any);
          }}
          onPressNotifications={() => {
            Haptics.selectionAsync();
            router.push("/notifications" as any);
          }}
          onPressAvatar={() => {
            Haptics.selectionAsync();
            router.push("/(tabs)/profile" as any);
          }}
        />
      </View>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 170, gap: 18 }}
      >
        <CategoryIconRow
          categories={CATEGORY_ROW}
          activeId={activeCategory}
          onPress={(id) => setActiveCategory((cur) => (cur === id ? null : id))}
          size="sm"
        />

        <Divider />

        <View style={styles.greetRow}>
          <View style={styles.greetText}>
            <View style={styles.greetTitleRow}>
              <View style={[styles.greetDot, { backgroundColor: C.txt }]} />
              <Text style={[styles.greetTitle, { color: C.txt }]} numberOfLines={1}>
                Hello, {meData?.me?.name?.split(" ")[0] || "there"}
              </Text>
            </View>
            <Text style={[styles.greetAddr, { color: C.txt3 }]} numberOfLines={2}>
              {address}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              refreshLocation();
            }}
            activeOpacity={0.82}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={[styles.updateBtn, { backgroundColor: C.accent }]}
          >
            <RotateCw size={12} color={C.accentInv} strokeWidth={2.2} />
            <Text style={[styles.updateBtnText, { color: C.accentInv }]}>Update</Text>
          </TouchableOpacity>
        </View>

        <FilterPillsRow
          filters={CAUSE_GROUP_PILLS}
          activeIds={activeCause ? [activeCause] : []}
          onToggle={(id) => {
            Haptics.selectionAsync();
            setActiveCause((cur) => (cur === id ? null : id));
          }}
          rows={1}
        />

        <FilterPillsRow
          filters={FILTERS}
          activeIds={activeFilters}
          onToggle={(id) => {
            Haptics.selectionAsync();
            toggleFilter(id);
          }}
        />

        <Divider />

        <TrendingSection
          title="Near you"
          items={nearby}
          onSeeAll={handleSeeAll}
          onPressItem={openBusiness}
        />

        <Divider />

        <NearbyMiniMap
          userCoords={userCoords}
          pins={nearbyPins}
          onPress={() => openExplore()}
        />

        <Divider />

        <View style={styles.bannerVideoBox}>
          <VideoPlayer
            source={require("@/assets/Find.mp4")}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            shouldPlay
            isLooping
            isMuted
          />
        </View>
        <View style={styles.bannerVideoTextBox}>
          <Text style={[styles.bannerVideoText, { color: C.txt }]}>
            Discover, Connect, Support!
          </Text>
          <Text style={[styles.bannerVideoSubtext, { color: C.txt3 }]}>
            Where values become action.
          </Text>
          <TouchableOpacity
            onPress={() => openExplore()}
            activeOpacity={0.82}
            style={[styles.bannerVideoCta, { backgroundColor: C.accent }]}
          >
            <Text style={[styles.bannerVideoCtaText, { color: C.accentInv }]}>
              Explore now
            </Text>
          </TouchableOpacity>
        </View>

        <Divider />


        <PromoBanner
          title="Shop your values"
          subtitle="Discover local businesses making a real difference nearby."
          ctaLabel="Explore causes"
          onPress={() => openExplore()}
        />

        <Divider />

        <TrendingSection
          title="Featured businesses"
          items={featured}
          onSeeAll={handleSeeAll}
          onPressItem={openBusiness}
        />

        <Divider />

        <TrendingSection
          title="Top rated near you"
          items={topRated}
          onSeeAll={handleSeeAll}
          onPressItem={openBusiness}
        />
      </ScrollView>

      {/* Floating above the tab bar rather than pinned under the header —
          reachable from anywhere in the scroll without hiding content. */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 45, zIndex: 20 }}>
        <HomeSearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search businesses, causes…"
          onPressMap={() => openExplore()}
          onSubmit={() => {
            if (search.trim()) openExplore({ q: search.trim() });
          }}
        />
      </View>

      <CauseGroupModal
        visible={openCauseGroup != null}
        group={openCauseGroup}
        groupLabel={openCauseGroup ? CAUSE_TAG_GROUP_LABELS[openCauseGroup] : ""}
        businesses={allBusinesses}
        onPressBusiness={(id) => {
          setOpenCauseGroup(null);
          router.push(`/business/${id}` as any);
        }}
        onClose={() => setOpenCauseGroup(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  greetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: layout.screenPadding,
    paddingTop: 4,
  },
  greetText: {
    flex: 1,
    gap: 3,
  },
  greetTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  greetDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  greetTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 18,
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  greetAddr: {
    fontFamily: "Roobert-Medium",
    fontSize: 12,
    lineHeight: 16,
    paddingLeft: 14,
  },
  updateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  updateBtnText: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
  },
  bannerVideoBox: {
    height: 190,
    marginHorizontal: layout.screenPadding,
    borderRadius: layout.cardRadiusLg,
    overflow: "hidden",
  },
  bannerVideoTextBox: {
    paddingHorizontal: layout.screenPadding,
  },
  bannerVideoText: {
    fontFamily: "Roobert-Heavy",
    fontSize: 17,
    paddingHorizontal: 4,
  },
  bannerVideoSubtext: {
    fontFamily: "Roobert-Regular",
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
    marginTop: 2,
  },
  bannerVideoCta: {
    alignSelf: "flex-start",
    marginTop: 10,
    marginHorizontal: 4,
    paddingVertical: 18,
    borderRadius: 80,
    width: '100%',
    alignItems: "center",
    justifyContent: "center",
  },
  bannerVideoCtaText: {
    fontFamily: "Roobert-Bold",
    fontSize: 16,
    letterSpacing: -0.2,
  },
});
