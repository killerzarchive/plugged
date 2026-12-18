import { ALL_BUSINESSES } from "@/app/apollo/queries/general";
import {
  businessMatchesCategory,
  deriveTopCategories,
  getCategoryIcon,
  titleCase,
} from "@/constants/businessCategories";
import { layout } from "@/constants/layout";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import { LoadError } from "@/components/ui/LoadError";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { haversineKm } from "@/lib/geo";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, Search, X } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE, Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Business {
  id: string;
  name: string;
  avatar?: string;
  type?: (string | null)[];
  location?: { latitude?: number; longitude?: number; address?: string };
  tags?: { tag?: { name?: string | null } | null }[];
}

/** Case-insensitive match against name, categories, cause tags and address. */
function businessMatchesQuery(b: Business, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    b.name,
    ...(b.type ?? []),
    ...(b.tags ?? []).map((t) => t.tag?.name),
    b.location?.address,
  ];
  return haystack.some((v) => (v ?? "").toLowerCase().includes(needle));
}

const DEFAULT_REGION: Region = {
  latitude: 30.2672,
  longitude: -97.7431,
  latitudeDelta: 0.15,
  longitudeDelta: 0.15,
};

function BusinessPin({ business, active }: { business: Business; active: boolean }) {
  const C = useColors();
  const primaryType = business.type?.find((t) => !!t?.trim());
  const Icon = getCategoryIcon(primaryType ?? "");

  return (
    <View style={styles.pinWrap}>
      <View
        style={[
          styles.pinCircle,
          {
            backgroundColor: active ? C.accent : C.card,
            borderColor: active ? C.accent : C.border,
          },
        ]}
      >
        <Icon size={15} color={active ? C.accentInv : C.txt2} strokeWidth={1.8} />
      </View>
      <View style={[styles.pinTail, { backgroundColor: active ? C.accent : C.card }]} />
    </View>
  );
}

export default function ExploreScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(typeof params.q === "string" ? params.q : "");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [region, setRegion] = useState<Region>(DEFAULT_REGION);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapRef = useRef<MapView>(null);

  const { data, error, refetch } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES);
  const businesses = data?.allBusinesses ?? [];

  const categories = useMemo(() => deriveTopCategories(businesses, 10), [businesses]);

  // A new search from the Feed tab arrives as a fresh `q` param on an
  // already-mounted screen — sync it into the input.
  useEffect(() => {
    if (typeof params.q === "string") setQuery(params.q);
  }, [params.q]);

  const matchingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of businesses) {
      if (activeCategory && !businessMatchesCategory(b, activeCategory)) continue;
      if (!businessMatchesQuery(b, query)) continue;
      ids.add(b.id);
    }
    return ids;
  }, [businesses, activeCategory, query]);

  // Markers are always rendered from the full list (non-matches are dimmed)
  // — adding/removing react-native-maps markers on every keystroke crashes
  // intermittently under the New Architecture.
  const allPins = useBusinessesWithCoords(businesses);
  const pins = useMemo(
    () => allPins.filter((p) => matchingIds.has(p.business.id)),
    [allPins, matchingIds],
  );

  // The bottom panel: pins inside the visible viewport, or every match
  // anywhere while searching. Sorted nearest-to-center first.
  const searching = query.trim().length > 0;
  const visiblePins = useMemo(() => {
    const latMin = region.latitude - region.latitudeDelta / 2;
    const latMax = region.latitude + region.latitudeDelta / 2;
    const lngMin = region.longitude - region.longitudeDelta / 2;
    const lngMax = region.longitude + region.longitudeDelta / 2;
    return pins
      .filter((p) => searching || (p.lat >= latMin && p.lat <= latMax && p.lng >= lngMin && p.lng <= lngMax))
      .map((p) => ({ ...p, distanceKm: haversineKm(region.latitude, region.longitude, p.lat, p.lng) }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [pins, region, searching]);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const next: Region = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        };
        // initialRegion is only read on mount — move the map explicitly.
        setRegion(next);
        mapRef.current?.animateToRegion(next, 400);
      } catch {}
    })();
  }, []);

  function openBusiness(id: string) {
    Haptics.selectionAsync();
    router.push(`/business/${id}` as any);
  }

  function focusBusiness(business: Business, lat: number, lng: number) {
    Haptics.selectionAsync();
    setSelectedId(business.id);
    mapRef.current?.animateToRegion(
      { latitude: lat, longitude: lng, latitudeDelta: 0.02, longitudeDelta: 0.02 },
      350,
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />

      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
        initialRegion={region}
        onRegionChangeComplete={setRegion}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale={false}
        showsBuildings={false}
        showsTraffic={false}
        showsIndoors={false}
        rotateEnabled={false}
      >
        {allPins.map(({ business, lat, lng }) => (
          <Marker
            key={business.id}
            coordinate={{ latitude: lat, longitude: lng }}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
            opacity={matchingIds.has(business.id) ? 1 : 0.15}
            onPress={() => {
              if (matchingIds.has(business.id)) openBusiness(business.id);
            }}
          >
            <BusinessPin business={business} active={selectedId === business.id} />
          </Marker>
        ))}
      </MapView>

      {/* Search — filters the pins and the bottom panel live */}
      <View style={[styles.topOverlay, { paddingTop: insets.top + 10 }]}>
        <View style={[styles.searchPill, { backgroundColor: C.card, borderColor: C.border }]}>
          <Search size={15} color={C.txt3} strokeWidth={1.8} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search businesses, causes…"
            placeholderTextColor={C.txt3}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.searchInput, { color: C.txt }]}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => setQuery("")}
              activeOpacity={0.82}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={15} color={C.txt3} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {categories.map((cat) => {
            const active = activeCategory === cat.value;
            const Icon = getCategoryIcon(cat.value);
            return (
              <TouchableOpacity
                key={cat.value}
                onPress={() => {
                  Haptics.selectionAsync();
                  setActiveCategory((cur) => (cur === cat.value ? null : cat.value));
                }}
                activeOpacity={0.82}
                style={[
                  styles.chip,
                  { backgroundColor: active ? C.accent : C.card, borderColor: C.border },
                ]}
              >
                <Icon size={13} color={active ? C.accentInv : C.txt2} strokeWidth={1.8} />
                <Text style={[styles.chipLabel, { color: active ? C.accentInv : C.txt }]}>
                  {titleCase(cat.value)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Fixed bottom panel — rounded top, showcases the businesses
          currently visible inside the map's viewport. */}
      <View
        style={[
          styles.bottomPanel,
          { backgroundColor: C.bg, borderColor: C.border, bottom: insets.bottom + 56 },
        ]}
      >
        <View style={styles.panelHandleWrap}>
          <View style={[styles.panelHandle, { backgroundColor: C.border2 }]} />
        </View>

        <View style={styles.panelHeader}>
          <View style={[styles.countDot, { backgroundColor: C.accent }]} />
          <Text style={[styles.panelHeaderText, { color: C.txt }]}>
            {visiblePins.length} {visiblePins.length === 1 ? "business" : "businesses"} {searching ? "found" : "in view"}
          </Text>
        </View>

        {error && !data ? (
          <LoadError onRetry={() => { refetch(); }} />
        ) : visiblePins.length === 0 ? (
          <View style={styles.panelEmpty}>
            <Text style={[styles.panelEmptyText, { color: C.txt3 }]}>
              {searching
                ? `No businesses match "${query.trim()}"`
                : activeCategory
                ? "No matches in view — try zooming out or clearing filters"
                : "Pan or zoom the map to see businesses here"}
            </Text>
          </View>
        ) : (
          <FlatList
            horizontal
            data={visiblePins}
            keyExtractor={(p) => p.business.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.panelList}
            renderItem={({ item }) => {
              const active = selectedId === item.business.id;
              const primaryType = item.business.type?.find((t) => !!t?.trim());
              return (
                <TouchableOpacity
                  onPress={() => focusBusiness(item.business, item.lat, item.lng)}
                  activeOpacity={0.85}
                  style={[
                    styles.placeCard,
                    { backgroundColor: C.card, borderColor: active ? C.accent : C.border },
                  ]}
                >
                  <View style={[styles.placeAvatar, { backgroundColor: C.card2 }]}>
                    {item.business.avatar && (
                      <Image
                        source={{ uri: item.business.avatar }}
                        style={StyleSheet.absoluteFill}
                        resizeMode="cover"
                      />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.placeName, { color: C.txt }]} numberOfLines={1}>
                      {item.business.name}
                    </Text>
                    <Text style={[styles.placeMeta, { color: C.txt3 }]} numberOfLines={1}>
                      {item.distanceKm < 1 ? `${Math.round(item.distanceKm * 1000)} m` : `${item.distanceKm.toFixed(1)} km`}
                      {primaryType ? ` · ${titleCase(primaryType)}` : ""}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => openBusiness(item.business.id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <ChevronRight size={16} color={C.txt4} strokeWidth={2} />
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pinWrap: {
    alignItems: "center",
  },
  pinCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
  pinTail: {
    width: 2,
    height: 6,
    borderRadius: 1,
    marginTop: -1,
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    gap: 10,
  },
  searchPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: layout.inputHeight,
    marginHorizontal: layout.screenPadding,
    borderRadius: layout.inputRadius,
    borderWidth: layout.borderWidth,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    fontFamily: "Roobert-Regular",
    fontSize: 14,
  },
  chipRow: {
    paddingHorizontal: layout.screenPadding,
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    borderRadius: layout.pillRadius,
    borderWidth: layout.borderWidth,
    paddingHorizontal: 12,
  },
  chipLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
  },
  countDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bottomPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: layout.borderWidth,
    paddingTop: 10,
    paddingBottom: 14,
  },
  panelHandleWrap: {
    alignItems: "center",
    marginBottom: 10,
  },
  panelHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: layout.screenPadding,
    marginBottom: 12,
  },
  panelHeaderText: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 13,
  },
  panelEmpty: {
    paddingHorizontal: layout.screenPadding,
    paddingVertical: 18,
  },
  panelEmptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 12,
  },
  panelList: {
    paddingHorizontal: layout.screenPadding,
    gap: 10,
  },
  placeCard: {
    width: 220,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
    padding: 10,
  },
  placeAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: "hidden",
  },
  placeName: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 13,
    letterSpacing: -0.2,
  },
  placeMeta: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    marginTop: 2,
  },
});
