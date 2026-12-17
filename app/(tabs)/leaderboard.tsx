import { LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { Store, Trophy } from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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

interface Entry {
  periodPoints: number;
  business: {
    id: string;
    name: string;
    avatar?: string | null;
    type?: (string | null)[] | string | null;
    location?: { address?: string | null } | null;
    checkins?: { id: string; createdAt: string }[] | null;
  };
}

type Scope = "city" | "everywhere";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function firstType(t: Entry["business"]["type"]): string | null {
  if (!t) return null;
  if (typeof t === "string") return t;
  return t.find((x) => !!x?.trim()) ?? null;
}

/**
 * The weekly board: businesses ranked by community support (points from
 * check-ins and proof) over the last 7 days, in your city by default.
 */
export default function BoardScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [city, setCity] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("city");
  const [now] = useState(() => Date.now());

  const { data, loading, refetch, networkStatus } = useQuery<{ leaderboardBusinessesByPoints: Entry[] }>(
    LEADERBOARD_BUSINESSES_BY_POINTS,
    { variables: { period: "7d", take: 100 }, notifyOnNetworkStatusChange: true },
  );

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
        const [r] = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setCity(r?.city ?? r?.subregion ?? null);
      } catch {}
    })();
  }, []);

  const entries = useMemo(() => {
    const all = data?.leaderboardBusinessesByPoints ?? [];
    const scoped =
      scope === "city" && city
        ? all.filter((e) => (e.business.location?.address ?? "").toLowerCase().includes(city.toLowerCase()))
        : all;
    return scoped.filter((e) => e.periodPoints > 0);
  }, [data, scope, city]);

  const weekCheckins = (e: Entry) =>
    (e.business.checkins ?? []).filter((c) => now - new Date(c.createdAt).getTime() < WEEK_MS).length;

  const scopeLabel = scope === "city" && city ? city : "Everywhere";

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.title, { color: C.txt }]}>This week</Text>
        <Text style={[styles.subtitle, { color: C.txt3 }]}>
          Most-supported businesses · {scopeLabel}
        </Text>
        {city && (
          <View style={[styles.segment, { backgroundColor: C.card, borderColor: C.border }]}>
            {(["city", "everywhere"] as const).map((s) => {
              const active = scope === s;
              return (
                <TouchableOpacity
                  key={s}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setScope(s);
                  }}
                  activeOpacity={0.82}
                  style={[styles.segmentItem, active && { backgroundColor: C.accent }]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? C.accentInv : C.txt3 },
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {s === "city" ? city : "Everywhere"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.txt} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => String(e.business.id)}
          contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
          refreshControl={
            <RefreshControl
              refreshing={networkStatus === 4}
              onRefresh={() => {
                refetch();
              }}
              tintColor={C.txt3}
            />
          }
          renderItem={({ item, index }) => {
            const rank = index + 1;
            const top = rank <= 3;
            const checkins = weekCheckins(item);
            const type = firstType(item.business.type);
            return (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(`/business/${item.business.id}`);
                }}
                activeOpacity={0.82}
                style={[
                  styles.row,
                  { borderBottomColor: C.border },
                  rank === 1 && [styles.firstRow, { backgroundColor: C.card, borderColor: C.border }],
                ]}
              >
                <Text style={[styles.rank, { color: top ? C.txt : C.txt3 }]}>{rank}</Text>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: C.card2 },
                    rank === 1 && { borderColor: C.accent, borderWidth: 1.5 },
                  ]}
                >
                  {item.business.avatar ? (
                    <Image source={{ uri: item.business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  ) : (
                    <Store size={16} color={C.txt3} strokeWidth={1.8} />
                  )}
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{item.business.name}</Text>
                  <Text style={[styles.meta, { color: C.txt3 }]} numberOfLines={1}>
                    {[`${checkins} check-in${checkins === 1 ? "" : "s"}`, type].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <View style={styles.pointsCol}>
                  <Text style={[styles.points, { color: C.txt }]}>{item.periodPoints.toLocaleString()}</Text>
                  <Text style={[styles.pointsLabel, { color: C.txt3 }]}>pts</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Trophy size={28} color={C.txt3} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, { color: C.txt }]}>No support yet this week</Text>
              <Text style={[styles.emptySub, { color: C.txt3 }]}>
                Check in with proof to put a business on the board.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/checkin")}
                activeOpacity={0.82}
                style={[styles.emptyBtn, { backgroundColor: C.accent }]}
              >
                <Text style={[styles.emptyBtnText, { color: C.accentInv }]}>Check in</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: layout.screenPadding, paddingBottom: 12, gap: 4 },
  title: { fontFamily: "Roobert-Bold", fontSize: 28, letterSpacing: -0.8 },
  subtitle: { fontFamily: "Roobert-Regular", fontSize: 13 },
  segment: {
    flexDirection: "row",
    borderWidth: layout.borderWidth,
    borderRadius: 10,
    padding: 3,
    marginTop: 12,
  },
  segmentItem: { flex: 1, borderRadius: 7, paddingVertical: 7, alignItems: "center" },
  segmentText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  segmentTextActive: { fontFamily: "Roobert-SemiBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    marginHorizontal: layout.screenPadding,
    borderBottomWidth: layout.borderWidth,
  },
  firstRow: {
    marginHorizontal: layout.screenPadding - 10,
    paddingHorizontal: 10,
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
    borderBottomWidth: layout.borderWidth,
    marginBottom: 4,
  },
  rank: { width: 22, fontFamily: "Roobert-Bold", fontSize: 15, textAlign: "center" },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  meta: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  pointsCol: { alignItems: "flex-end" },
  points: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.4 },
  pointsLabel: { fontFamily: "Roobert-Medium", fontSize: 10 },
  empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 40, gap: 8 },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 17, marginTop: 6 },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 13, textAlign: "center", lineHeight: 19 },
  emptyBtn: {
    marginTop: 12,
    paddingHorizontal: 22,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { fontFamily: "Roobert-Bold", fontSize: 14 },
});
