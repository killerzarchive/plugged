import {
  LEADERBOARD_BUSINESSES,
  LEADERBOARD_BUSINESSES_BY_POINTS,
  LEADERBOARD_USERS_BY_POINTS,
  ME_QUERY,
} from "@/app/apollo/queries/general";
import { getActivityStatus } from "@/components/ui/BusinessRow";
import { MedalCard } from "@/components/ui/MedalCard";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import { type Palette, useThemedStyles } from "@/hooks/useThemedStyles";
import { getAvatarColor } from "@/lib/avatarColor";
import { useMedals } from "@/hooks/useMedals";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { LinearGradient } from "expo-linear-gradient";
import * as ExpoLocation from "expo-location";
import { router } from "expo-router";
import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Zap,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated as RNAnimated,
  Dimensions,
  FlatList,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { getCityState } from "@/lib/address";
import MapView, { Heatmap, Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

function isVideo(uri: string): boolean {
  return /\.(mp4|mov|m4v|webm|m3u8)(\?|$)/i.test(uri);
}

function PulseDot({ color = "#fff", size = 5 }: { color?: string; size?: number }) {
  const opacity = useRef(new RNAnimated.Value(1)).current;
  useEffect(() => {
    const anim = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(opacity, { toValue: 0.15, duration: 600, useNativeDriver: true }),
        RNAnimated.timing(opacity, { toValue: 1,    duration: 600, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, []);
  return (
    <RNAnimated.View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignSelf: "center", opacity }}
    />
  );
}

function CrownIcon({
  size = 20,
  color = "#E1306C",
}: {
  size?: number;
  color?: string;
}) {
  const h = size * 0.75;
  return (
    <Svg width={size} height={h} viewBox="0 0 100 75">
      <Path
        d="M3,68 Q50,74 97,68 L88,36 L78,52 L68,24 L58,44 L50,16 L42,44 L32,24 L22,52 L12,36 Z"
        fill={color}
      />
      <Circle cx="12" cy="27" r="9" fill={color} />
      <Circle cx="32" cy="15" r="9" fill={color} />
      <Circle cx="50" cy="7" r="9" fill={color} />
      <Circle cx="68" cy="15" r="9" fill={color} />
      <Circle cx="88" cy="27" r="9" fill={color} />
    </Svg>
  );
}

const { width: SW } = Dimensions.get("window");
const SIDE = 18;

const geocodeCache = new Map<string, { lat: number; lng: number }>();

// ─── Types ────────────────────────────────────────────────────────────────────
interface CheckIn {
  id: string;
  createdAt?: string;
}
interface PostEntry {
  id: string;
  createdAt?: string;
}
interface BusinessEntry {
  id: string;
  name: string;
  avatar?: string;
  type?: string;
  points?: number;
  checkins?: CheckIn[];
  posts?: PostEntry[];
  displayPosts?: { id: string; media?: string }[];
  location?: { latitude: number; longitude: number; address?: string };
}
interface LeaderboardEntry {
  periodPoints: number;
  business: BusinessEntry;
}
interface ContributorUser {
  id: string;
  name: string;
  pfp?: string;
  points?: number;
  visits?: number;
  followersCount?: number;
  businesses?: { id: string }[];
  reviews?: { id: string }[];
  posts?: { id: string }[];
}
interface ContributorEntry {
  periodPoints: number;
  user: ContributorUser;
}
type Period = "24h" | "7d" | "30d";

const PERIODS: { key: Period; label: string; dot: string }[] = [
  { key: "24h", label: "Daily", dot: "#0A84FF" },
  { key: "7d", label: "Weekly", dot: "#0A84FF" },
  { key: "30d", label: "Monthly", dot: "#0A84FF" },
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cutoff(p: Period): number {
  const now = Date.now();
  if (p === "24h") return now - 86_400_000;
  if (p === "7d") return now - 604_800_000;
  return now - 2_592_000_000;
}

function checkinCount(h: BusinessEntry, p: Period): number {
  if (!h.checkins?.length) return 0;
  const since = cutoff(p);
  return h.checkins.filter(
    (ci) => ci.createdAt && new Date(ci.createdAt).getTime() >= since,
  ).length;
}

function postCount(h: BusinessEntry, p: Period): number {
  if (!h.posts?.length) return 0;
  const since = cutoff(p);
  return h.posts.filter(
    (post) => post.createdAt && new Date(post.createdAt).getTime() >= since,
  ).length;
}

// ─── Explore-style map pin ────────────────────────────────────────────────────
function BusinessPin({
  business,
  live,
  isTop,
  onReady,
}: {
  business: BusinessEntry;
  live: boolean;
  isTop?: boolean;
  onReady?: () => void;
}) {
  const C = useColors();
  const styles = useThemedStyles(makeStyles);
  const circle = (
    <View style={[styles.pinCircle, live && { borderColor: "transparent" }]}>
      {business.avatar ? (
        <Image
          source={{ uri: business.avatar }}
          style={{ width: "100%", height: "100%", borderRadius: 999 }}
          resizeMode="cover"
          onLoad={onReady}
          onError={onReady}
        />
      ) : (
        <MapPin size={16} color={C.txt} />
      )}
    </View>
  );

  return (
    <View style={{ alignItems: "center" }}>
      {isTop && <CrownIcon size={18} color="#f9bf00" />}
      {live ? (
        <LinearGradient
          colors={["#833AB4", "#0A84FF", "#833AB4"]}
          start={{ x: 0, y: 1 }}
          end={{ x: 1, y: 0 }}
          style={{
            borderRadius: 30,
            padding: 2.5,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {circle}
        </LinearGradient>
      ) : (
        circle
      )}
      <View
        style={[styles.pinTriangle, live && { borderTopColor: "#E1306C" }]}
      />
    </View>
  );
}

function LeaderboardMarker({
  business,
  lat,
  lng,
  isTop,
}: {
  business: BusinessEntry;
  lat: number;
  lng: number;
  isTop?: boolean;
}) {
  const [ready, setReady] = useState(!business.avatar);
  const live = checkinCount(business, "24h") > 0;
  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={!ready}
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/profile-view?type=business&id=${business.id}` as any);
      }}
    >
      <BusinessPin
        business={business}
        live={live}
        isTop={isTop}
        onReady={() => setReady(true)}
      />
    </Marker>
  );
}

// ─── Cover image helper ───────────────────────────────────────────────────────
function CoverImage({
  uri,
  initial,
  fontSize = 40,
}: {
  uri?: string;
  initial: string;
  fontSize?: number;
}) {
  const C = useColors();
  return uri ? (
    <Image
      source={{ uri }}
      style={{ width: "100%", height: "100%" }}
      resizeMode="cover"
    />
  ) : (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: getAvatarColor(initial),
      }}
    >
      <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize }}>
        {initial}
      </Text>
    </View>
  );
}

// ─── Top 3 strip (header) ─────────────────────────────────────────────────────
function TopThreeStrip({
  items,
}: {
  items: ({ business: BusinessEntry; periodPoints: number } | undefined)[];
}) {
  const C = useColors();
  const [p1, p2, p3] = items;
  // display order: 2nd, 1st (center), 3rd
  const slots: { item: typeof p1; rank: number; size: number }[] = [
    { item: p2, rank: 2, size: 36 },
    { item: p1, rank: 1, size: 46 },
    { item: p3, rank: 3, size: 36 },
  ];
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
      }}
    >
      {slots.map(({ item, rank, size }) => {
        const r = size / 2;
        if (!item) return <View key={rank} style={{ flex: 1 }} />;
        const initial = item.business.name?.[0]?.toUpperCase() ?? "?";
        return (
          <TouchableOpacity
            key={item.business.id}
            style={{ flex: 1, alignItems: "center", gap: 8 }}
            onPress={() => {
              Haptics.selectionAsync();
              router.push(`/profile-view?type=business&id=${item.business.id}` as any);
            }}
            activeOpacity={0.82}
          >
            <View style={{ position: "relative" }}>
              <LinearGradient
                colors={["#0A84FF", "#0A84FF", "#0A84FF"]}
                start={{ x: 0, y: 1 }}
                end={{ x: 1, y: 0 }}
                style={{
                  width: size,
                  height: size,
                  borderRadius: r,
                  padding: 2.5,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: r - 2,
                    overflow: "hidden",
                    backgroundColor: C.bg3,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CoverImage
                    uri={item.business.avatar}
                    initial={initial}
                    fontSize={size * 0.28}
                  />
                </View>
              </LinearGradient>
              {rank === 1 && (
                <View
                  style={{
                    position: "absolute",
                    top: -5,
                    right: -1,
                    transform: [{ rotate: "30deg" }],
                  }}
                >
                  <CrownIcon size={19} color="#f9bf00" />
                </View>
              )}
            </View>
            <View style={{ alignItems: "center", gap: 2 }}>
              <Text
                style={{
                  color: C.txt,
                  fontFamily: "Roobert-SemiBold",
                  fontSize: 10,
                  letterSpacing: -0.2,
                  maxWidth: 100,
                  textAlign: "center",
                }}
                numberOfLines={1}
              >
                {item.business.name}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Carousel card (rank 4+) ──────────────────────────────────────────────────
function LeaderboardCard({
  rank,
  business,
  periodPoints,
}: {
  rank: number;
  business: BusinessEntry;
  periodPoints: number;
  period: Period;
}) {
  const C = useColors();
  const score = checkinCount(business, "24h");
  const { color, label } = getActivityStatus(score);
  const live = score > 0 || postCount(business, "24h") > 0;
  const cover = business.avatar ?? business.displayPosts?.[0]?.media;
  const mediaPosts = (business.displayPosts ?? []).filter((p) => p.media);
  const visiblePosts = mediaPosts.slice(0, 3);
  const overflow = mediaPosts.length - 3;

  return (
    <View style={{ width: SW, paddingHorizontal: 15 }}>
      <View style={{ borderRadius: 40, borderColor: C.border, padding: 16, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, position: "relative" }}>

        {/* Top row */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, marginRight: 8 }}>

            {/* Avatar + rank badge */}
            <View>
              <LinearGradient
                colors={live ? ["#833AB4", "#0A84FF", "#833AB4"] : [C.card2, C.card2]}
                start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }}
                style={{ width: 50, height: 50, borderRadius: 30, padding: 2.5, alignItems: "center", justifyContent: "center" }}
              >
                <View style={{ width: "100%", height: "100%", borderRadius: 28, overflow: "hidden", borderWidth: 2, borderColor: C.bg, backgroundColor: C.bg3, alignItems: "center", justifyContent: "center" }}>
                  {cover
                    ? <Image source={{ uri: cover }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                    : <MapPin size={16} color={C.txt2} strokeWidth={1.5} />
                  }
                </View>
              </LinearGradient>
              {/* Rank badge */}
              <View style={{ position: "absolute", bottom: -5, left: -5, backgroundColor: C.bg, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border }}>
                <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 10, letterSpacing: -0.3 }}>#{rank}</Text>
              </View>
            </View>

            {/* Name + status + points */}
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.6, lineHeight: 24 }} numberOfLines={1}>
                {business.name}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                <PulseDot color={color} size={6} />
                <Text style={{ color, fontFamily: "Roobert-Bold", fontSize: 11 }}>{label}</Text>
                {business.type && (
                  <Text style={{ color: C.txt2, fontFamily: "Roobert-SemiBold", fontSize: 11 }}>{business.type}</Text>
                )}
              </View>
              <Text style={{ color: "#0A84FF", fontFamily: "Roobert-Bold", fontSize: 11, letterSpacing: -0.2, marginTop: 3 }}>
                {periodPoints.toLocaleString()} pts
              </Text>
            </View>
          </View>

          {/* Stacked post thumbnails */}
          {visiblePosts.length > 0 && (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {visiblePosts.map((post, i) => (
                <View key={post.id} style={{ width: 44, height: 44, borderRadius: 22, overflow: "hidden", backgroundColor: C.bg3, borderWidth: 4, borderColor: C.card, marginLeft: i === 0 ? 0 : -12, zIndex: 3 - i }}>
                  {isVideo(post.media!) ? (
                    <VideoPlayer source={{ uri: post.media! }} style={{ width: "100%", height: "100%" }} contentFit="cover" shouldPlay isLooping isMuted />
                  ) : (
                    <Image source={{ uri: post.media! }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                  )}
                </View>
              ))}
              {overflow > 0 && (
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.bg3, borderWidth: 4, borderColor: C.card, marginLeft: -12, zIndex: 0, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: C.txt2, fontFamily: "Roobert-Bold", fontSize: 11 }}>+{overflow}</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Location row */}
        {business.location?.address ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 6 }}>
            <View style={{ width: 34, height: 34, borderRadius: 9, backgroundColor: C.card2, alignItems: "center", justifyContent: "center" }}>
              <Navigation size={15} color={C.txt} strokeWidth={1.5} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.txt, fontFamily: "Roobert-Bold", fontSize: 15 }}>Location</Text>
              <Text numberOfLines={2} style={{ color: C.txt2, fontFamily: "Roobert-Medium", fontSize: 11.5, lineHeight: 16, marginTop: 3, marginRight: 70 }}>
                {business.location.address}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Navigate button */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(`/profile-view?type=business&id=${business.id}` as any)}
          style={{ position: "absolute", bottom: 20, right: 19, width: 48, height: 48, borderRadius: 24, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}
        >
          <ArrowRight size={18} color={C.accentInv} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function LeaderboardScreen() {
  const C = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [headerH, setHeaderH] = useState(0);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [period, setPeriod] = useState<Period>("7d");
  const [scope, setScope] = useState<"city" | "world">("city");
  const [mode, setMode] = useState<"businesses" | "contributors" | "rewards">("businesses");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [, setUserCity] = useState<string | null>(null);
  const [geocodeTick, setGeocodeTick] = useState(0);

  const { data: meData } = useQuery<{ me: { pfp?: string } }>(ME_QUERY);
  const mePfp = meData?.me?.pfp;

  const { data, loading, error } = useQuery<{
    leaderboardBusinessesByPoints: LeaderboardEntry[];
  }>(LEADERBOARD_BUSINESSES_BY_POINTS, {
    variables: { period, take: 50 },
    fetchPolicy: "cache-and-network",
  });

  // Fallback: fetch all businesses for when no point transactions exist yet
  const { data: fallbackData } = useQuery<{
    leaderboardBusinesses: BusinessEntry[];
  }>(LEADERBOARD_BUSINESSES, { fetchPolicy: "cache-and-network" });

  // Contributors tab — top users by points this period
  const { data: contributorsData } = useQuery<{
    leaderboardUsersByPoints: ContributorEntry[];
  }>(LEADERBOARD_USERS_BY_POINTS, {
    variables: { period, take: 50 },
    fetchPolicy: "cache-and-network",
  });
  const contributors = contributorsData?.leaderboardUsersByPoints ?? [];

  // Rewards tab — the medal/badge system, earned vs. locked
  const { medals, totalPoints: rewardPoints } = useMedals();

  const pointEntries = data?.leaderboardBusinessesByPoints ?? [];
  const hasPointData = pointEntries.length > 0;

  // If no point data yet, build entries from the fallback query ranked by checkin count
  const allEntries: LeaderboardEntry[] = hasPointData
    ? pointEntries
    : (fallbackData?.leaderboardBusinesses ?? [])
        .map((h) => ({
          business: h,
          periodPoints: h.points ?? checkinCount(h, period) * 10,
        }))
        .sort((a, b) => b.periodPoints - a.periodPoints);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allBusinesses = useMemo(() => allEntries.map((e) => e.business), [data, fallbackData, period]);

  useEffect(() => {
    (async () => {
      try {
        const { status } =
          await ExpoLocation.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = await ExpoLocation.getCurrentPositionAsync({
          accuracy: ExpoLocation.Accuracy.Balanced,
        });
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setUserCoords(coords);
        const geo = await ExpoLocation.reverseGeocodeAsync({
          latitude: coords.lat,
          longitude: coords.lon,
        });
        if (geo?.[0]?.city) setUserCity(geo[0].city);
      } catch {}
    })();
  }, []);

  // Geocode every business address — address is ground truth, DB coords are user GPS at check-in
  useEffect(() => {
    const needsGeocode = allBusinesses.filter(
      (h) => !!h.location?.address && !geocodeCache.has(h.id),
    );
    if (!needsGeocode.length) return;
    (async () => {
      let didUpdate = false;
      for (let i = 0; i < needsGeocode.length; i += 5) {
        await Promise.all(
          needsGeocode.slice(i, i + 5).map(async (h) => {
            try {
              const results = await ExpoLocation.geocodeAsync(h.location!.address!);
              if (results?.[0]) {
                geocodeCache.set(h.id, { lat: results[0].latitude, lng: results[0].longitude });
                didUpdate = true;
              }
            } catch {}
          }),
        );
      }
      if (didUpdate) setGeocodeTick((t) => t + 1);
    })();
  }, [allBusinesses]);

  const RADIUS_KM = 80.47; // 50 miles

  // Resolve each business to its real coords: geocoded address > raw DB fallback
  const withCoords = useMemo(() => {
    return allBusinesses
      .map((h) => {
        const geo = geocodeCache.get(h.id);
        const rawLat = h.location?.latitude;
        const rawLng = h.location?.longitude;
        const hasRaw =
          rawLat != null && rawLng != null && !(rawLat === 0 && rawLng === 0);
        const lat = geo?.lat ?? (hasRaw ? rawLat! : undefined);
        const lng = geo?.lng ?? (hasRaw ? rawLng! : undefined);
        return lat != null && lng != null ? { business: h, lat, lng } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [allBusinesses, geocodeTick]);

  // All businesses within 50 miles using real coords
  const nearbyAll = useMemo(() => {
    return withCoords.filter(({ lat, lng }) => {
      if (!userCoords) return true;
      return haversineKm(userCoords.lat, userCoords.lon, lat, lng) <= RADIUS_KM;
    });
  }, [withCoords, userCoords]);

  const pointsMap = useMemo(
    () => new Map(allEntries.map((e) => [e.business.id, e.periodPoints])),
    [allEntries],
  );

  const scopedList = scope === "city" ? nearbyAll : withCoords;

  // Extract unique cities from scoped list for the city pills
  const nearbyCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { business } of scopedList) {
      const addr = business.location?.address;
      if (!addr) continue;
      const parts = addr.split(",").map((s) => s.trim()).filter(Boolean);
      const city = parts.length >= 4 ? parts[1] : parts[0];
      if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count >= 4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([city]) => city);
  }, [scopedList]);

  // Filter by selected city
  const cityFiltered = useMemo(() => {
    if (!selectedCity) return scopedList;
    return scopedList.filter(({ business }) =>
      (business.location?.address ?? "").includes(selectedCity),
    );
  }, [scopedList, selectedCity]);

  // Ranked list: cityFiltered sorted by server-computed period points
  const ranked = useMemo(() => {
    return cityFiltered
      .map(({ business }) => ({
        business,
        periodPoints: pointsMap.get(business.id) ?? 0,
      }))
      .sort((a, b) => b.periodPoints - a.periodPoints)
      .slice(0, 50);
  }, [cityFiltered, pointsMap]);

  const [p1, p2, p3] = ranked;
  const rest = ranked.slice(3);

  const cityTotalPoints = useMemo(
    () => cityFiltered.reduce((sum, { business }) => sum + (pointsMap.get(business.id) ?? 0), 0),
    [cityFiltered, pointsMap],
  );

  const heatPoints = useMemo(() => {
    const maxPts = Math.max(...withCoords.map(({ business }) => pointsMap.get(business.id) ?? 0), 1);
    return withCoords
      .map(({ business, lat, lng }) => ({
        latitude: lat,
        longitude: lng,
        weight: Math.max(0.1, ((pointsMap.get(business.id) ?? 0) / maxPts) * 10),
      }));
  }, [withCoords, pointsMap]);

  // Fit map to all nearby businesses using real coords
  const mapRegion = useMemo(() => {
    if (nearbyAll.length === 0) {
      return {
        latitude: userCoords?.lat ?? 30.2672,
        longitude: userCoords?.lon ?? -97.7431,
        latitudeDelta: 0.06,
        longitudeDelta: 0.06,
      };
    }
    const lats = nearbyAll.map((x) => x.lat);
    const lngs = nearbyAll.map((x) => x.lng);
    const minLat = Math.min(...lats),
      maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs),
      maxLng = Math.max(...lngs);
    const pad = 0.025;
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max(0.04, maxLat - minLat + pad),
      longitudeDelta: Math.max(0.04, maxLng - minLng + pad),
    };
  }, [nearbyAll, userCoords]);

  if (loading && !data) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt3} size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 40,
        }}
      >
        <StatusBar barStyle={C.statusBar} />
        <Text
          style={{
            color: C.txt2,
            fontFamily: "Roobert-Regular",
            fontSize: 14,
            textAlign: "center",
          }}
        >
          {error.message}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar
        barStyle={C.statusBar}
      />

      {/* ── Full-screen map behind everything ── */}
      <View
        style={{
          position: "absolute",
          top: mapExpanded ? 0 : headerH,
          left: 0,
          right: 0,
          bottom: 0,
          borderTopLeftRadius: mapExpanded ? 0 : 40,
          borderTopRightRadius: mapExpanded ? 0 : 40,
          overflow: "hidden",
        }}
      >
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          provider={PROVIDER_GOOGLE}
          customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
          region={mapRegion}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsScale={false}
          showsBuildings={false}
          showsTraffic={false}
          showsIndoors={false}
          rotateEnabled={false}
          pitchEnabled={false}
          moveOnMarkerPress={false}
        >
          {cityFiltered.slice(0, 30).map(({ business, lat, lng }) => (
            <LeaderboardMarker
              key={business.id}
              business={business}
              lat={lat}
              lng={lng}
              isTop={business.id === ranked[0]?.business.id}
            />
          ))}
          {userCoords && (
            <Marker
              coordinate={{
                latitude: userCoords.lat,
                longitude: userCoords.lon,
              }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  borderWidth: 2.5,
                  borderColor: "#fff",
                  overflow: "hidden",
                  backgroundColor: C.card,
                }}
              >
                {mePfp ? (
                  <Image
                    source={{ uri: mePfp }}
                    style={{ width: "100%", height: "100%" }}
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    style={{
                      flex: 1,
                      backgroundColor: C.card2,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: C.txt,
                      }}
                    />
                  </View>
                )}
              </View>
            </Marker>
          )}
          {mapExpanded && heatPoints.length > 0 && (
            <Heatmap
              points={heatPoints}
              radius={60}
              opacity={0.72}
              gradient={{
                colors: ["#0A84FF", "#833AB4", "#E1306C", "#FF6B35"],
                startPoints: [0.1, 0.4, 0.7, 1.0],
                colorMapSize: 256,
              }}
            />
          )}
        </MapView>
      </View>

      {/* ── Black header with podium ── */}
      <View
        onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}
        style={[styles.topHeader, { paddingTop: insets.top, zIndex: 2, display: mapExpanded ? "none" : "flex" }]}
      >
        {/* Mode switch — Businesses / Contributors / Rewards */}
        <View style={{ flexDirection: "row", gap: 6, marginBottom: 12 }}>
          {(
            [
              { key: "businesses", label: "Businesses" },
              { key: "contributors", label: "Contributors" },
              { key: "rewards", label: "Rewards" },
            ] as const
          ).map((m) => {
            const active = mode === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                onPress={() => {
                  Haptics.selectionAsync();
                  setMode(m.key);
                }}
                activeOpacity={0.82}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 15,
                  backgroundColor: active ? C.accent : C.card,
                }}
              >
                <Text
                  style={{
                    color: active ? C.accentInv : C.txt2,
                    fontFamily: "Roobert-Bold",
                    fontSize: 11,
                  }}
                >
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Title row */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: C.txt,
              }}
            />
            <Text style={styles.screenTitle}>leaderboard</Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: C.card,
              borderRadius: 20,
              padding: 3,
              gap: 2,
              borderColor: C.border,
              borderWidth: StyleSheet.hairlineWidth,
            }}
          >
            {(["city", "world"] as const).map((s) => (
              <TouchableOpacity
                key={s}
                onPress={() => {
                  Haptics.selectionAsync();
                  setScope(s);
                  setSelectedCity(null);
                }}
                activeOpacity={0.82}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                  borderRadius: 15,
                  backgroundColor: scope === s ? C.accent : "transparent",
                }}
              >
                <Text
                  style={{
                    color: scope === s ? C.accentInv : C.txt,
                    fontFamily: "Roobert-Bold",
                    fontSize: 11,
                  }}
                >
                  {s === "city" ? "City" : "World"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Podium */}
        {(p1 || p2 || p3) && (
          <View style={{ paddingTop: 10, paddingBottom: 3 }}>
            <TopThreeStrip items={[p1, p2, p3]} />
          </View>
        )}
      </View>

      {/* ── Map top overlay: city points + expand ── */}
      <View
        style={{
          position: "absolute",
          top: mapExpanded ? insets.top + 14 : headerH + 14,
          left: 16,
          right: 16,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          zIndex: 20,
        }}
      >
        <View style={styles.pointsOverlayPill}>
          <Zap size={11} color="#FFD700" strokeWidth={2.5} fill="#FFD700" />
          <Text style={styles.pointsOverlayText}>
            {cityTotalPoints.toLocaleString()} pts
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => { Haptics.selectionAsync(); setMapExpanded((v) => !v); }}
          activeOpacity={0.82}
          style={styles.expandBtn}
        >
          {mapExpanded
            ? <Minimize2 size={15} color={C.txt} strokeWidth={2} />
            : <Maximize2 size={15} color={C.txt} strokeWidth={2} />
          }
        </TouchableOpacity>
      </View>

      {/* ── City pills overlay on map ── */}
      {nearbyCities.length > 0 && (
        <View style={{ position: "absolute", top: mapExpanded ? insets.top + 55 : headerH + 55, left: 0, right: 0, zIndex: 5 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            <TouchableOpacity
              onPress={() => { Haptics.selectionAsync(); setSelectedCity(null); }}
              activeOpacity={0.82}
              style={{
                flexDirection: "row", alignItems: "center", gap: 6,
                paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
                backgroundColor: selectedCity === null ? C.accent : C.card,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: selectedCity === null ? C.accent : C.border,
              }}
            >
              <PulseDot color="#0A84FF" size={5} />
              <Text style={{
                color: selectedCity === null ? C.accentInv : C.txt,
                fontFamily: "Roobert-Bold", fontSize: 12,
              }}>All</Text>
            </TouchableOpacity>
            {nearbyCities.map((city) => (
              <TouchableOpacity
                key={city}
                onPress={() => { Haptics.selectionAsync(); setSelectedCity(city === selectedCity ? null : city); }}
                activeOpacity={0.82}
                style={{
                  flexDirection: "row", alignItems: "center", gap: 6,
                  paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
                  backgroundColor: selectedCity === city ? C.accent : C.card,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: selectedCity === city ? C.accent : C.border,
                }}
              >
                <PulseDot color="#0A84FF" size={5} />
                <Text style={{
                  color: selectedCity === city ? C.accentInv : C.txt,
                  fontFamily: "Roobert-Bold", fontSize: 12,
                }}>{city}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── Floating period pills ── */}
      {!mapExpanded && <View style={styles.pillRow}>
        {PERIODS.map((p) => {
          const active = period === p.key;
          return (
            <TouchableOpacity
              key={p.key}
              onPress={() => {
                Haptics.selectionAsync();
                setPeriod(p.key);
              }}
              activeOpacity={0.75}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? C.accent : C.card,
                },
              ]}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
              >
                <PulseDot color={active ? "#0A84FF" : C.txt} size={5} />
                <Text
                  style={{
                    color: active ? C.accentInv : C.txt2,
                    fontFamily: "Roobert-Bold",
                    fontSize: 11,
                  }}
                >
                  {p.label}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>}

      {/* ── Floating carousel (rank 4+) ── */}
      {!mapExpanded && <FlatList
        data={[...rest].sort((a, b) => b.periodPoints - a.periodPoints)}
        keyExtractor={({ business }) => business.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={SW}
        removeClippedSubviews
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        style={styles.carousel}
        contentContainerStyle={{ paddingHorizontal: 0 }}
        renderItem={({ item, index }) => (
          <LeaderboardCard
            rank={index + 4}
            business={item.business}
            periodPoints={item.periodPoints}
            period={period}
          />
        )}
      />}

      {/* ── Contributors / Rewards overlay — covers the map+business view
          entirely when active, leaving the businesses tab untouched ── */}
      {mode !== "businesses" && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: C.bg, zIndex: 10, paddingTop: insets.top + 96 },
          ]}
        >
          {mode === "contributors" ? (
            <FlatList
              data={contributors}
              keyExtractor={(e) => e.user.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push(`/user/${item.user.id}` as any);
                  }}
                  activeOpacity={0.82}
                  style={styles.contributorRow}
                >
                  <Text style={[styles.contributorRank, { color: index < 3 ? "#0A84FF" : C.txt3 }]}>
                    #{index + 1}
                  </Text>
                  <View style={[styles.contributorAvatar, { backgroundColor: item.user.pfp ? C.card2 : getAvatarColor(item.user.name) }]}>
                    {item.user.pfp ? (
                      <Image source={{ uri: item.user.pfp }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    ) : (
                      <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize: 14 }}>
                        {item.user.name[0]?.toUpperCase()}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.contributorName, { color: C.txt }]} numberOfLines={1}>
                      {item.user.name}
                    </Text>
                    <Text style={[styles.contributorMeta, { color: C.txt3 }]}>
                      {item.user.businesses?.length ?? 0} businesses · {item.user.reviews?.length ?? 0} reviews · {item.user.posts?.length ?? 0} posts
                    </Text>
                  </View>
                  <Text style={[styles.contributorPts, { color: C.txt }]}>
                    {item.periodPoints.toLocaleString()} pts
                  </Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <Text style={{ color: C.txt3, fontFamily: "Roobert-Medium", fontSize: 13, textAlign: "center", marginTop: 40 }}>
                  No contributors yet this period.
                </Text>
              }
            />
          ) : (
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 100 }}>
              <View style={[styles.rewardsSummary, { backgroundColor: C.card }]}>
                <Text style={[styles.rewardsSummaryLabel, { color: C.txt3 }]}>TOTAL EARNED</Text>
                <Text style={[styles.rewardsSummaryPts, { color: C.txt }]}>{rewardPoints.toLocaleString()} pts</Text>
              </View>
              <View style={styles.medalGrid}>
                {medals.map((m) => (
                  <MedalCard key={m.id} medal={m} />
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  contributorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  contributorRank: {
    width: 28,
    fontFamily: "Roobert-Bold",
    fontSize: 13,
  },
  contributorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  contributorName: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 14,
  },
  contributorMeta: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    marginTop: 2,
  },
  contributorPts: {
    fontFamily: "Roobert-Bold",
    fontSize: 13,
  },
  rewardsSummary: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  rewardsSummaryLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 10,
    letterSpacing: 0.5,
  },
  rewardsSummaryPts: {
    fontFamily: "Roobert-Bold",
    fontSize: 28,
    letterSpacing: -0.6,
    marginTop: 4,
  },
  medalGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  mapFade: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  topHeader: {
    backgroundColor: C.bg,
    flexDirection: "column",
    paddingHorizontal: SIDE,
    paddingBottom: 14,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  screenTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 22,
    letterSpacing: -0.6,
    color: C.txt,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  // Floating pills
  pillRow: {
    position: "absolute",
    bottom: 270,
    left: 26,
    right: 26,
    flexDirection: "row",
    gap: 8,
  },
  // Carousel
  carousel: {
    position: "absolute",
    bottom: 80,
    left: 0,
    right: 0,
  },
  pill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: 20,
  },
  // Rank row list
  // Map pins
  pinCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.card,
    borderWidth: 2,
    borderColor: C.accent,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  pinTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: C.accent,
    marginTop: -1,
  },
  pointsOverlayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: C.bg,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pointsOverlayText: {
    color: C.txt,
    fontFamily: "Roobert-Bold",
    fontSize: 13,
    letterSpacing: -0.2,
  },
  expandBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
  },
});

