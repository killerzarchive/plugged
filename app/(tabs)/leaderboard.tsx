import { LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { Podium } from "@/components/board/Podium";
import { Avatar } from "@/components/ui/Avatar";
import { TabHeader } from "@/components/ui/TabHeader";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { boardEntries } from "@/lib/board";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { MapPin, Trophy } from "lucide-react-native";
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
    tags?: { causeTagId: string; status?: string | null; tag: { id: string; name: string } }[] | null;
  };
}

type Scope = "city" | "everywhere";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;


/** The business's cause tags people haven't disputed, in order, as Explore's cards pick them. */
function liveTags(b: Entry["business"]): string[] {
  return (b.tags ?? []).filter((t) => t.status !== "DISPUTED").map((t) => t.tag.name);
}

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

  const checkedInToday = (e: Entry) =>
    (e.business.checkins ?? []).some((c) => now - new Date(c.createdAt).getTime() < DAY_MS);

  const weekCheckins = (e: Entry) =>
    (e.business.checkins ?? []).filter((c) => now - new Date(c.createdAt).getTime() < WEEK_MS).length;

  // Your city always sits beside the title; the chips say "Near you" / "Everywhere".
  const placeLabel = city ?? "Everywhere";
  // First three on the podium, everyone else in the list below it.
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <TabHeader title="board" dot />
      <View style={styles.header}>
        {/* Same as Home and Explore: blue dot and words on the left, where on the right. */}
        <View style={styles.greeting}>
          <View style={styles.greetingLeft}>
            <View style={[styles.greetingDot, { backgroundColor: C.checkin }]} />
            <Text style={[styles.greetingText, { color: C.txt2 }]} numberOfLines={1}>
              most supported <Text style={[styles.greetingStrong, { color: C.txt }]}>this week</Text>
            </Text>
          </View>
          <View style={styles.location} accessibilityLabel={`You're in ${placeLabel}`}>
            <MapPin size={15} color={C.bg} fill={C.txt} strokeWidth={2} />
            <Text style={[styles.locationText, { color: C.txt }]} numberOfLines={1}>{placeLabel}</Text>
          </View>
        </View>
        {city && (
          <View style={styles.segment}>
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentItem,
                    { backgroundColor: active ? C.accent : C.bg, borderColor: active ? C.accent : C.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? C.accentInv : 'white' },
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {s === "city" ? "Near you" : "Everywhere"}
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
          ListHeaderComponent={
            podium.length > 0 ? (
              <>
                <Podium top={podium} style={styles.podium} />
                {rest.length > 0 ? (
                  <View style={styles.sectionRow}>
                    <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
                    <Text style={[styles.section, { color: C.txt }]}>Still climbing</Text>
                  </View>
                ) : null}
              </>
            ) : undefined
          }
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
            const today = checkedInToday(item);
            const tags = liveTags(item.business);
            const tag = tags[0] ?? null;
            const moreTags = tags.length - 1;
            return (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(`/business/${item.business.id}`);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={`Number ${rank}, ${item.business.name}, ${item.periodPoints} points this week`}
                style={[styles.row, { }]}
              >
                <Avatar
                  uri={item.business.avatar}
                  name={item.business.name}
                  size={44}
                  radius={22}
                  color={getAvatarColor(String(item.business.id))}
                />
                <View style={styles.flex}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{item.business.name}</Text>
                    {tag ? (
                      <View style={[styles.tag, { backgroundColor: C.checkin }]}>
                        <Text style={[styles.tagText, { color: C.txt }]} numberOfLines={1}>#{tag}</Text>
                      </View>
                    ) : null}
                    {/* Any other tags as a count, outlined so the row keeps one blue item. */}
                    {moreTags > 0 ? (
                      <View
                        style={[styles.moreTags, { backgroundColor: C.checkin }]}
                        accessibilityLabel={`${moreTags} more cause${moreTags === 1 ? "" : "s"}`}
                      >
                        <Text style={[styles.tagText, { color: C.txt }]}>+{moreTags}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.metaRow}>
                    {/* Blue means "live now": someone checked in here today. */}
                    {today ? <View style={[styles.liveDot, { backgroundColor: C.checkin }]} /> : null}
                    <Text style={[styles.meta, { color: C.txt3 }]} numberOfLines={1}>
                    {[
                      `${item.periodPoints.toLocaleString()} points`,
                      `${checkins} check-in${checkins === 1 ? "" : "s"}`,
                      type,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    </Text>
                  </View>
                </View>
                <View style={[styles.rankBadge, { backgroundColor: C.accent }]}>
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
  greeting: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: -6 },
  greetingLeft: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  greetingDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  greetingText: { flexShrink: 1, fontFamily: "Roobert-Medium", fontSize: 20, letterSpacing: -0.5 },
  greetingStrong: { fontFamily: "Roobert-Bold" },
  location: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "45%" },
  locationText: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  section: { fontFamily: "Roobert-Bold", fontSize: 22, letterSpacing: -0.6 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // The name gives way first, so the tag stays readable.
  tag: { flexShrink: 0, maxWidth: "50%", height: 22, paddingHorizontal: 9, borderRadius: 6, justifyContent: "center" },
  moreTags: {
    flexShrink: 0,
    height: 22,
    minWidth: 22,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tagText: { fontFamily: "Roobert-SemiBold", fontSize: 11, letterSpacing: -0.1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  // Two separate chips, like ChipRow: the chosen one white, the other outlined.
  segment: { flexDirection: "row", gap: 8, marginTop: 12, marginHorizontal: 32 },
  segmentItem: {
    flex: 1,
    borderRadius: 24,
    borderWidth: layout.borderWidth * 2,
    paddingVertical: 13,
    alignItems: "center",
  },
  segmentText: { fontFamily: "Roobert-Bold", fontSize: 12 },
  segmentTextActive: { fontFamily: "Roobert-Bold" },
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
  name: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  meta: { flexShrink: 1, fontFamily: "Roobert-SemiBold", fontSize: 12 },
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
