import { LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { Podium } from "@/components/board/Podium";
import { Avatar } from "@/components/ui/Avatar";
import { TabHeader } from "@/components/ui/TabHeader";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getAvatarColor, rankColor } from "@/lib/avatarColor";
import { boardEntries } from "@/lib/board";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { Trophy } from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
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
    return boardEntries(data?.leaderboardBusinessesByPoints ?? [], scope === "city" ? city : null);
  }, [data, scope, city]);

  const weekCheckins = (e: Entry) =>
    (e.business.checkins ?? []).filter((c) => now - new Date(c.createdAt).getTime() < WEEK_MS).length;

  const scopeLabel = scope === "city" && city ? city : "Everywhere";
  // First three on the podium, everyone else in the list below it.
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <TabHeader title="board" />
      <View style={styles.header}>
        <Text style={[styles.subtitle, { color: C.txt3 }]}>
          Most supported this week · {scopeLabel}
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
          data={rest}
          keyExtractor={(e) => String(e.business.id)}
          ListHeaderComponent={podium.length > 0 ? <Podium top={podium} style={styles.podium} /> : undefined}
          contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}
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
            const rank = index + 4;
            const checkins = weekCheckins(item);
            const type = firstType(item.business.type);
            return (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(`/business/${item.business.id}`);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={`Number ${rank}, ${item.business.name}, ${item.periodPoints} points this week`}
                style={[styles.row, { backgroundColor: C.card }]}
              >
                <Avatar
                  uri={item.business.avatar}
                  name={item.business.name}
                  size={44}
                  radius={22}
                  color={getAvatarColor(String(item.business.id))}
                />
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{item.business.name}</Text>
                  <Text style={[styles.meta, { color: C.txt3 }]} numberOfLines={1}>
                    {[
                      `${item.periodPoints.toLocaleString()} pts`,
                      `${checkins} check-in${checkins === 1 ? "" : "s"}`,
                      type,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <View style={[styles.rankBadge, { backgroundColor: rankColor(rank) }]}>
                  <Text style={[styles.rankText, { color: C.accentInv }]}>{rank}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            podium.length > 0 ? undefined : (
            <View style={styles.empty}>
              <Trophy size={28} color={C.txt3} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, { color: C.txt }]}>No support yet this week</Text>
              <Text style={[styles.emptySub, { color: C.txt3 }]}>
                Check in with proof to put a business on the board.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/checkin")}
                activeOpacity={0.82}
                style={[styles.emptyBtn, { backgroundColor: C.accent }]}
              >
                <Text style={[styles.emptyBtnText, { color: C.accentInv }]}>Check in</Text>
              </TouchableOpacity>
            </View>
            )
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
  header: { paddingHorizontal: 18, paddingBottom: 14, gap: 4 },
  subtitle: { fontFamily: "Roobert-Regular", fontSize: 13 },
  segment: {
    flexDirection: "row",
    borderWidth: layout.borderWidth,
    borderRadius: 20,
    padding: 4,
    marginTop: 12,
  },
  segmentItem: { flex: 1, borderRadius: 16, paddingVertical: 8, alignItems: "center" },
  segmentText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  segmentTextActive: { fontFamily: "Roobert-SemiBold" },
  podium: { marginTop: 6, marginBottom: 22 },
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
  rankBadge: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  rankText: { fontFamily: "Roobert-Bold", fontSize: 13 },
  name: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  meta: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 40, gap: 8 },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 17, marginTop: 6 },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 13, textAlign: "center", lineHeight: 19 },
  emptyBtn: {
    marginTop: 12,
    paddingHorizontal: 22,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { fontFamily: "Roobert-Bold", fontSize: 14 },
});
